// Robot TJM → MisterPlan. Asks our database what is pending, opens MisterPlan ONLY if there is something
// to do (or for the 6-hourly check), acts, reads the planning again and reports what it SAW.
//
//   node robot.mjs              service: loops for ever
//   node robot.mjs --entrar     signs in and says how the session is; changes nothing
//   node robot.mjs --una-vez    one pass, even if the switch is off
//
// Secrets: systemd credentials (never env, never logs). It never types a validation code: MisterPlan mails
// the account owner and a person validates the device.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import puppeteer from 'puppeteer-core';
import { ventanas, tramos } from './plan.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(process.env.ROBOT_CONFIG || join(AQUI, 'config.json'), 'utf8'));
const secreto = (n) => readFileSync(join(process.env.CREDENTIALS_DIRECTORY || '/nonexistent', n), 'utf8').trim().replace(/^[A-Z_]+=/, ''); // pegar-clave.py writes NAME=value
const PAGINA = readFileSync(join(AQUI, 'pagina.js'), 'utf8');
const DIR_PERFIL = process.env.STATE_DIRECTORY ? join(process.env.STATE_DIRECTORY, 'chrome') : join(AQUI, '.perfil');

const POR_SEGUNDOS = 20, RELEER_CADA = 6 * 3600e3, MAX_ABRIR = 40;
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);

const rpc = async (fn, args) => {
    const r = await fetch(`${cfg.supabase_url}/rest/v1/rpc/${fn}`, {
        method: 'POST', signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json', apikey: cfg.supabase_publica },
        body: JSON.stringify({ p_token: secreto('token'), ...args }),
    });
    if (!r.ok) throw new Error(`base_${r.status}`);
    return r.json();
};
const parte = (sesion, error = null, noches = []) => rpc('tjm_mp_robot_parte', { p_sesion: sesion, p_error: error, p_noches: noches });

class SinSesion extends Error { constructor(estado) { super(estado); this.estado = estado; } }

async function conPlanning(tarea) {
    const nav = await puppeteer.launch({
        executablePath: cfg.chrome, headless: true, userDataDir: DIR_PERFIL,
        defaultViewport: { width: 1310, height: 1000 }, args: ['--lang=es-ES', '--disable-dev-shm-usage', '--no-first-run'],
    });
    try {
        const p = (await nav.pages())[0] || await nav.newPage();
        p.setDefaultTimeout(30000);
        p.on('dialog', (d) => d.dismiss().catch(() => {}));
        const url = `${cfg.misterplan_url}?tipo_elemento=1&id_elemento=${cfg.establecimiento}`;
        await p.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

        // A dead session (or a device MisterPlan no longer knows) is bounced to the login page by script, seconds
        // AFTER the app page has loaded. Wait for one of the two before deciding which one this is.
        await p.waitForFunction(() => document.querySelector('input[name=AS_int_campo_pass]')
            || document.querySelector('#selector_casa')?.selectedOptions?.[0]?.text.trim(), { timeout: 45000 });

        if (await p.$('input[name=AS_int_campo_pass]')) {
            await p.type('input[name=AS_int_campo_usu]', secreto('usuario'));
            await p.type('input[name=AS_int_campo_pass]', secreto('clave'));
            await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle2', timeout: 45000 }).catch(() => {}), p.click('[name=AS_int_btn_entrar]')]);
            // The app paints itself seconds after loading: do not take a slow page for a rejected password.
            if (!(await p.waitForSelector('#selector_casa', { timeout: 15000 }).catch(() => null))) {
                const t = await p.evaluate(() => document.body.innerText.slice(0, 1500));
                const validar = /valid|dispositivo|verific/i.test(t);
                log('entrada: no pasa ·', validar ? 'pide validar el dispositivo' : 'usuario o clave rechazados', '·', t.replace(/\s+/g, ' ').slice(0, 220));
                throw new SinSesion(validar ? 'validar' : 'sin_sesion');
            }
            await p.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
        }
        // The selector exists before its options do.
        await p.waitForFunction(() => document.querySelector('#selector_casa')?.selectedOptions?.[0]?.text.trim());
        await p.evaluate(PAGINA);
        const casa = await p.evaluate(() => window.__tjm.establecimiento());
        if (!casa.includes(`[${cfg.establecimiento}]`)) throw new Error('establecimiento_equivocado');
        if (!tarea) return null;
        // The menu entry, by its text.
        const pulsado = await p.evaluate(() => {
            const a = [...document.querySelectorAll('a')].find((x) => x.innerText.trim() === 'Planning' && x.offsetWidth > 0);
            a?.click(); return !!a;
        });
        if (!pulsado) throw new Error('no_encuentro_el_planning');
        await p.waitForSelector('.diaEvnt');
        await dormir(2500);
        return await tarea(p);
    } finally { await nav.close().catch(() => {}); }
}

const hab = (apto) => { const h = cfg.apartamentos[apto]; if (!h) throw new Error('apartamento_desconocido ' + apto); return h; };
const enPagina = (p, fn, ...a) => p.evaluate((f, x) => window.__tjm[f](...x), fn, a);

async function pasada({ cerrar, abrir, releer }) {
    if (abrir.length > MAX_ABRIR) throw new Error(`demasiadas_noches_por_abrir ${abrir.length}`); // something is wrong upstream
    return conPlanning(async (p) => {
        const todas = [...cerrar, ...abrir, ...releer];
        const vistas = [], fallos = [];
        const primera = await enPagina(p, 'irA', todas.map((x) => x.noche).sort()[0]);
        if (!primera) throw new Error('el_planning_no_cambia_de_fecha');
        for (const desde of ventanas(todas.map((x) => x.noche), primera.length)) {
            let dias = await enPagina(p, 'irA', desde);
            if (!dias) throw new Error('el_planning_no_cambia_de_fecha');
            const aqui = (x) => dias.includes(x.noche);
            const intentar = async (que, f) => {
                try { await f(); log('hecho ·', que); }
                catch (e) { fallos.push(`${que}: ${e.message.split('\n')[0]}`); log('fallo ·', que, '·', e.message.split('\n')[0]); }
                dias = await enPagina(p, 'irA', desde) || dias;
            };
            // Close before open: when a stay moves, the new nights are the urgent ones.
            const libres = [];
            for (const x of cerrar.filter(aqui)) if ((await enPagina(p, 've', hab(x.apto), x.noche))?.ve === 'libre') libres.push(x);
            for (const t of tramos(libres))
                await intentar(`cerrar ${t.apto} ${t.noches[0]} (${t.noches.length}) ${t.clave}`, () => enPagina(p, 'bloquear', hab(t.apto), t.noches, t.clave));
            for (const x of abrir.filter(aqui))
                if ((await enPagina(p, 've', hab(x.apto), x.noche))?.ve === 'propio')
                    await intentar(`abrir ${x.apto} ${x.noche}`, () => enPagina(p, 'desbloquear', hab(x.apto), x.noche, x.id_bloqueo));
            // Fresh read: this, and not what was clicked, is what gets reported.
            for (const x of todas.filter(aqui)) {
                const v = await enPagina(p, 've', hab(x.apto), x.noche);
                if (v) vistas.push({ apto: x.apto, noche: x.noche, ve: v.ve, id_bloqueo: v.id_bloqueo });
            }
        }
        return { vistas, fallos };
    });
}

async function unaVuelta({ forzar = false, releerYa = false } = {}) {
    const t = await rpc('tjm_mp_robot_tarea', {});
    if (!t.activo && !forzar) return 'apagado';
    // Device not validated: every try mails the family a new link. The database says when it is worth trying again
    // (someone validated a device, a day went by, or a person asked for a link).
    if (t.esperar_validacion && !forzar) return 'esperando_validacion';
    if (!t.cerrar.length && !t.abrir.length && !releerYa) return 'nada';
    if (!t.cerrar.length && !t.abrir.length && !t.releer.length) { await conPlanning(null); await parte('ok'); return 'sesion_ok'; }
    log(`pasada · cerrar ${t.cerrar.length} · abrir ${t.abrir.length} · releer ${t.releer.length}`);
    const { vistas, fallos } = await pasada(t);
    const r = await parte('ok', fallos[0] || null, vistas);
    log('parte ·', vistas.length, 'noches vistas ·', r.cambiadas, 'cambian');
    if (fallos.length) throw new Error('con_fallos');
    return 'hecho';
}

const arg = process.argv[2];
if (arg === '--entrar') {
    try { await conPlanning(null); await parte('ok'); log('sesión: ok'); }
    catch (e) { await parte(e.estado || 'error', e.message).catch(() => {}); log('sesión:', e.estado || e.message); process.exitCode = 1; }
} else if (arg === '--una-vez') {
    log(await unaVuelta({ forzar: true, releerYa: true }));
} else {
    let ultima = 0, seguidos = 0;
    log('robot en marcha');
    for (;;) {
        let pausa = POR_SEGUNDOS * 1000;
        try {
            const toca = Date.now() - ultima > RELEER_CADA;
            const r = await unaVuelta({ releerYa: toca });
            if (r === 'hecho' || r === 'sesion_ok') ultima = Date.now();
            if (r === 'esperando_validacion') ultima = 0; // the first pass after validating re-reads everything
            seguidos = 0;
        } catch (e) {
            seguidos++;
            log('error ·', e.message.split('\n')[0]);
            await parte(e.estado || (e.message === 'con_fallos' ? 'ok' : 'error'), e.message.split('\n')[0]).catch(() => {});
            // A rejected password is not hammered: every try could lock the family's account.
            // Not validated: keep asking the database, which holds the next try back (0092).
            pausa = e.estado === 'validar' ? POR_SEGUNDOS * 1000 : e.estado ? 60 * 60e3 : Math.min(60e3 * 2 ** Math.min(seguidos - 1, 4), 15 * 60e3);
        }
        await dormir(pausa);
    }
}
