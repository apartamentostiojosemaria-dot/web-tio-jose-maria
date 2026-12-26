// Functions that run INSIDE the MisterPlan planning page (selectors verified on 26-dic-2026).
// They never use coordinates: the page scrolls when the bottom bar appears.
(() => {
    const espera = (ms) => new Promise((r) => setTimeout(r, ms));
    const hasta = async (f, ms = 12000) => {
        const fin = Date.now() + ms;
        while (Date.now() < fin) { const v = f(); if (v) return v; await espera(150); }
        return null;
    };
    const celda = (hab, noche) => document.querySelector(`.diaEvnt[id_hab_base="${hab}"][fecha="${noche}"]`);
    const titulo = (e) => (e.getAttribute('data-original-title') || e.getAttribute('title') || '').replace(/<[^>]+>/g, ' ').trim();
    const esPropio = (t) => /^TJM-[A-Z0-9]{4,}/.test(t);
    const propios = () => [...document.querySelectorAll('.TCD_BloqueoEvnt')].filter((e) => esPropio(titulo(e)));

    const cerrarModales = async () => {
        document.querySelectorAll('.modal.show .close, .modal.in .close').forEach((b) => b.click());
        await hasta(() => !document.querySelector('.modal.show, .modal.in'), 3000);
    };

    // What the screen shows for one night. Geometry, because whole-house blocks are drawn as «ghosts»
    // over every row, and a stay may start before the window does.
    const ve = (hab, noche) => {
        const c = celda(hab, noche);
        if (!c) return null;
        const r = c.getBoundingClientRect();
        const x = r.left + r.width / 2 + 4, y = r.top + r.height / 2;
        const encima = [...document.querySelectorAll('.reserva')].filter((e) => {
            const q = e.getBoundingClientRect();
            return q.width > 0 && q.left <= x && q.right >= x && q.top <= y && q.bottom >= y;
        });
        const mio = encima.find((e) => e.classList.contains('TCD_BloqueoEvnt') && esPropio(titulo(e)));
        // A real stay wins over any block, so a clash is never hidden.
        if (encima.some((e) => !e.classList.contains('bloqueo') && !e.classList.contains('bloqueo_fantasma'))) return { ve: 'reserva' };
        if (mio) return { ve: 'propio', id_bloqueo: mio.getAttribute('id_reserva'), titulo: titulo(mio).split(' ')[0] };
        if (encima.length) return { ve: 'bloqueo' };
        return { ve: 'libre' };
    };

    const establecimiento = () => document.querySelector('#selector_casa')?.selectedOptions?.[0]?.text || '';

    // dd/mm/yyyy, first day of the window. Resolves to the nights on screen.
    const irA = async (iso) => {
        await cerrarModales();
        const vieja = document.querySelector('.diaEvnt');
        const [a, m, d] = iso.split('-');
        window.iCl('#fecha_picker_planning').val(`${d}/${m}/${a}`).trigger('change');
        // The grid is replaced: wait for the old node to go and the first day to be the one asked for.
        const ok = await hasta(() => (!vieja || !vieja.isConnected) && document.querySelector('.diaEvnt')?.getAttribute('fecha') === iso);
        await espera(1200); // stays are drawn right after the grid
        if (!ok) return null;
        return [...new Set([...document.querySelectorAll('.diaEvnt')].map((e) => e.getAttribute('fecha')))].sort();
    };

    // One block for consecutive nights of one apartment. Saves only if the form lists EXACTLY those nights.
    const bloquear = async (hab, noches, clave) => {
        if (!esPropio(clave)) throw new Error('clave_no_valida');
        await cerrarModales();
        window.iCl('.diaEvnt.selected').removeClass('selected');
        for (const n of noches) if (ve(hab, n)?.ve !== 'libre') throw new Error('noche_no_libre ' + n);
        celda(hab, noches[0]).click();
        await espera(250);
        if (noches.length > 1) { celda(hab, noches[noches.length - 1]).click(); await espera(250); }
        document.querySelector('li.nuevoBloqueoEvnt')?.click();
        const campo = await hasta(() => document.querySelector('.modal.show #TCD_Bloqueo_Titulo, .modal.in #TCD_Bloqueo_Titulo'));
        if (!campo) throw new Error('no_sale_el_formulario');
        await espera(400);
        const modal = campo.closest('.modal');
        const lista = [...modal.querySelectorAll('.TCD_Bloqueo_Habitaciones')]
            .map((e) => `${e.getAttribute('id_habitacion')}/${e.getAttribute('fecha')}`).sort();
        const quiero = noches.map((n) => `${hab}/${n}`).sort();
        if (JSON.stringify(lista) !== JSON.stringify(quiero)) { await cerrarModales(); throw new Error('formulario_con_otras_noches'); }
        campo.value = clave;
        modal.querySelector('.guardarBloqueosEvnt').click();
        const hecho = await hasta(() => [...document.querySelectorAll('.modal.show, .modal.in')].some((m) => /creado con [eé]xito/i.test(m.innerText)));
        await cerrarModales();
        if (!hecho) throw new Error('no_confirma_el_bloqueo');
        return true;
    };

    // Removes ONE night of ONE own block. Refuses if anything else is selected.
    const desbloquear = async (hab, noche, id) => {
        await cerrarModales();
        const e = propios().find((x) => x.getAttribute('id_habitacion') === String(hab)
            && x.getAttribute('fecha') === noche && x.getAttribute('id_reserva') === String(id));
        if (!e) throw new Error('bloqueo_propio_no_encontrado');
        if (!e.classList.contains('seleccionado')) e.click();
        await espera(400);
        const sel = [...document.querySelectorAll('.bloqueo.seleccionado')];
        if (sel.length !== 1 || sel[0] !== e) throw new Error('seleccion_inesperada ' + sel.length);
        document.querySelector('li.borrarBloqueosEvnt, .borrarBloqueosEvnt').click();
        const ido = await hasta(() => !propios().some((x) => x.getAttribute('fecha') === noche && x.getAttribute('id_habitacion') === String(hab)));
        await cerrarModales();
        if (!ido) throw new Error('no_se_quita_el_bloqueo');
        return true;
    };

    window.__tjm = { ve, irA, bloquear, desbloquear, establecimiento, cerrarModales };
})();
