// Edge function: vigilar-web
// ==========================
// Comprueba cada hora (cron `tjm-vigilar-web`) que tiojosemaria.com es NUESTRA web:
//   · DNS (DoH de Google y de Cloudflare): `@` y `www` dan solo 148.230.126.72 y ninguna IPv6,
//   · la portada abre por https con certificado válido y es la nuestra (no el WordPress viejo),
//   · el certificado más reciente emitido para el dominio (Cert Spotter) caduca en más de 15 días.
// Guarda el resultado con `tjm_anotar_salud_web` (migración 0085), que avisa al móvil y abre una tarea
// cuando algo se rompe, y avisa otra vez cuando se arregla.
//
// Por qué existe: el 21-nov-2026 Hostinger activó solo su CDN en el hosting viejo de la cuenta de Pep,
// reescribió el DNS y durante seis días se sirvió el WordPress antiguo con el certificado caducado.
// Nadie lo vio hasta que Jesús entró en la web.
//
// verify_jwt = false: la llama el cron con la llave del sistema (Vault), o el panel con sesión de quien gestiona.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DOMINIO = "tiojosemaria.com";
const IP_SERVIDOR = "148.230.126.72";
const DIAS_MINIMOS_CERT = 15;

const sb = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function conTiempo(url: string, init: RequestInit = {}, ms = 12000): Promise<Response> {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

// One DoH lookup. Returns the final records of that type (CNAME chain followed by the resolver).
async function resolver(proveedor: "google" | "cloudflare", nombre: string, tipo: "A" | "AAAA"): Promise<string[] | null> {
    const url = proveedor === "google"
        ? `https://dns.google/resolve?name=${nombre}&type=${tipo}`
        : `https://cloudflare-dns.com/dns-query?name=${nombre}&type=${tipo}`;
    try {
        const r = await conTiempo(url, { headers: { accept: "application/dns-json" } });
        const d = (await r.json()) as { Status: number; Answer?: Array<{ type: number; data: string }> };
        const num = tipo === "A" ? 1 : 28;
        return (d.Answer ?? []).filter((a) => a.type === num).map((a) => a.data).sort();
    } catch {
        return null; // resolver unreachable: not counted as a failure
    }
}

async function revisarDns() {
    const problemas: string[] = [];
    const detalle: Record<string, unknown> = {};
    for (const nombre of [DOMINIO, `www.${DOMINIO}`]) {
        for (const prov of ["google", "cloudflare"] as const) {
            const [a, aaaa] = await Promise.all([resolver(prov, nombre, "A"), resolver(prov, nombre, "AAAA")]);
            detalle[`${nombre} (${prov})`] = { A: a, AAAA: aaaa };
            if (a !== null && (a.length !== 1 || a[0] !== IP_SERVIDOR))
                problemas.push(`${nombre} apunta a ${a.length ? a.join(", ") : "ninguna dirección"} en vez de ${IP_SERVIDOR}`);
            if (aaaa !== null && aaaa.length > 0)
                problemas.push(`${nombre} tiene una dirección IPv6 que no es nuestra (${aaaa.join(", ")})`);
        }
    }
    return { problemas: [...new Set(problemas)], detalle };
}

async function revisarPortada() {
    try {
        const r = await conTiempo(`https://${DOMINIO}/`, { redirect: "follow" }, 20000);
        const html = await r.text();
        const servidor = r.headers.get("server") ?? "";
        const esLaVieja = /wp-content|gtranslate/i.test(html) || /hcdn/i.test(servidor);
        const esLaNuestra = /Tío José María/.test(html) && !esLaVieja;
        const problemas: string[] = [];
        if (r.status !== 200) problemas.push(`la portada responde ${r.status}`);
        if (esLaVieja) problemas.push("se está sirviendo la web antigua (WordPress de Hostinger)");
        else if (!esLaNuestra) problemas.push("la portada no parece la nuestra");
        return { problemas, detalle: { status: r.status, server: servidor, ultima_publicacion: r.headers.get("last-modified") } };
    } catch (e) {
        // A TLS error (expired or wrong certificate) lands here as well.
        const msg = e instanceof Error ? e.message : String(e);
        return { problemas: [`la portada no abre por https (${msg.slice(0, 120)})`], detalle: { error: msg } };
    }
}

async function revisarCertificado() {
    try {
        const r = await conTiempo(`https://api.certspotter.com/v1/issuances?domain=${DOMINIO}&expand=dns_names`);
        if (!r.ok) return { problemas: [], detalle: { aviso: `certspotter ${r.status}` } };
        const lista = (await r.json()) as Array<{ dns_names: string[]; not_after: string; revoked?: boolean }>;
        const fechas = lista.filter((c) => !c.revoked && c.dns_names.includes(DOMINIO)).map((c) => Date.parse(c.not_after));
        if (!fechas.length) return { problemas: [], detalle: { aviso: "sin certificados en Cert Spotter" } };
        const caduca = new Date(Math.max(...fechas));
        const dias = Math.floor((caduca.getTime() - Date.now()) / 86_400_000);
        const problemas = dias < DIAS_MINIMOS_CERT
            ? [`el certificado caduca en ${dias} día(s) (${caduca.toISOString().slice(0, 10)}) y no se ha renovado`]
            : [];
        return { problemas, detalle: { caduca: caduca.toISOString(), dias } };
    } catch (e) {
        return { problemas: [], detalle: { aviso: e instanceof Error ? e.message : String(e) } };
    }
}

async function vigilar() {
    const [dns, portada, cert] = await Promise.all([revisarDns(), revisarPortada(), revisarCertificado()]);
    const problemas = [...dns.problemas, ...portada.problemas, ...cert.problemas];
    const ok = problemas.length === 0;
    const detalle = { dns: dns.detalle, portada: portada.detalle, certificado: cert.detalle };
    const { error } = await sb.rpc("tjm_anotar_salud_web", { p_ok: ok, p_problemas: problemas, p_detalle: detalle });
    return { ok, problemas, detalle, guardado: !error, error: error?.message };
}

let LLAVE_CRON: string | null = null;
async function llaveCron(): Promise<string> {
    if (LLAVE_CRON !== null) return LLAVE_CRON;
    const { data } = await sb.rpc("tjm_llave_cron");
    LLAVE_CRON = typeof data === "string" ? data : "";
    return LLAVE_CRON;
}

Deno.serve(async (req) => {
    if (req.method !== "POST") return json(405, { error: "metodo_no_permitido" });
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    let autorizado = !!token && (token === SERVICE_KEY || token === (await llaveCron()));
    if (!autorizado && token) {
        const { data } = await createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
            global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false },
        }).rpc("tjm_puede_gestionar");
        autorizado = data === true;
    }
    if (!autorizado) return json(401, { error: "no_autorizado" });
    return json(200, await vigilar());
});
