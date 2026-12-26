// Importador de reservas desde los correos de MisterPlan.
// ========================================================
// Lee el Gmail del negocio por IMAP, reconoce los avisos de MisterPlan
// (ver misterplan-correo.ts) y los convierte en reservas del sistema:
//
//   reserva nueva de un canal   → guest_bookings (channel = booking/airbnb/…)
//   cancelación desde Booking   → status 'cancelled' de la reserva con ese localizador
//   modificación desde Booking  → fechas / importe / pax de esa reserva
//   confirmación del motor web  → guest_bookings (channel 'web') + cobro en booking_payments
//   pre-reserva                 → solo se registra (aún no hay dinero ni reserva firme)
//
// IDEMPOTENCIA: cada correo deja fila en mail_import_log por Message-ID; un
// correo ya registrado no se vuelve a tocar. Y cada reserva se busca antes de
// crearla (localizador del canal, referencia de MisterPlan, o misma persona en
// las mismas fechas apuntada a mano) para no duplicar lo que ya está.
//
// LO QUE NO SE HACE SOLO: si el apartamento no se reconoce, si las fechas
// chocan con otra reserva viva o si hay que cancelar algo que no existe, la
// fila queda con necesita_atencion = true y se manda un correo de aviso (por
// SMTP con la misma cuenta que se lee, así no hace falta otra clave). Lo que
// detecta y no empuja a ningún sitio es decoración.
//
// Env: CORREO_TJM_USER, CORREO_TJM_PASS (contraseña de aplicación de Google),
//      SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, AVISOS_A (opcional, coma-separado).

import { ImapFlow, type FetchMessageObject } from "imapflow";
import { simpleParser } from "mailparser";
import nodemailer from "nodemailer";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parsearCorreoMisterPlan, type CorreoParseado } from "./misterplan-correo.js";
import { esDelIne, leerCorreoIne } from "./correo-ine.js";
import { notaFamilia, notaCancelada, notaCambios, notaCompletada } from "./nota-familia.js";

export interface Opciones {
    dryRun?: boolean;
    /** Solo correos recibidos a partir de aquí (por defecto: último registrado − 2 días, o el 11-sep-2026). */
    desde?: string;
    /** Tope de correos por pasada. */
    limite?: number;
    /** Tope de tiempo de TODA la pasada en ms (por defecto 95 s, por debajo de los 120 s de la tarea). */
    limiteMs?: number;
    log?: (msg: string, data?: unknown) => void;
}

export interface Resultado {
    leidos: number;
    procesados: number;
    acciones: Record<string, number>;
    atencion: Array<{ asunto: string; motivo: string }>;
    detalle: Array<Record<string, unknown>>;
    /** La pasada se cortó por tiempo: lo que faltó lo recoge la siguiente (idempotente por Message-ID). */
    cortada?: boolean;
}

const ARRANQUE_POR_DEFECTO = "2026-09-11"; // día del barrido manual de MisterPlan (§7 ter)
const REMITENTE = /ruralgest\.net|ruralgest\.com|misterplan/i;
/** Same senders, as an IMAP server-side search: only their mail is listed (not the whole box). */
const REMITENTES_IMAP = ["ruralgest", "misterplan", "ine.es"];
const LIMITE_PASADA_MS = 95_000;
/** MisterPlan notices are a few KB of HTML. Anything bigger (an attachment, a forwarded PDF) is not parsed:
 *  source + simpleParser keep several copies in memory and the task runs on a 0.5 GB machine (2-dic-2026). */
const TAMANO_MAX_BYTES = 2 * 1024 * 1024;

/** Marcas de correo «ya enviado» para reservas de canal: lo que ya manda el canal
 *  (confirmación, llegada, salida) y la promoción no se escriben encima. Los de
 *  7 días y víspera SÍ salen: llevan el enlace de los datos de la policía y el
 *  alias del canal reenvía (decisión de Jesús, 17-sep-2026; misma regla que
 *  sync-ical-imports). */
const EMAIL_FLAGS_CANAL = [
    "confirmation_email_sent_at", "arrival_email_sent_at",
    "departure_email_sent_at", "reactivation_email_sent_at",
];
const PLACEHOLDER_EMAIL = "sin-correo@example.invalid";

function env(nombre: string, obligatoria = true): string {
    const v = process.env[nombre];
    if (!v && obligatoria) throw new Error(`Falta la variable de entorno ${nombre}`);
    return v || "";
}

async function codigoReserva(semilla: string): Promise<string> {
    const { createHash } = await import("node:crypto");
    return "TJM-" + createHash("sha256").update(semilla).digest("hex").slice(0, 6).toUpperCase();
}

const hoyEs = () => new Date().toLocaleDateString("es-ES");

// ---------------------------------------------------------------------------
export async function importarCorreosMisterPlan(opts: Opciones = {}): Promise<Resultado> {
    const log = opts.log ?? (() => {});
    const dryRun = !!opts.dryRun;
    const user = env("CORREO_TJM_USER");
    const pass = env("CORREO_TJM_PASS");
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

    const res: Resultado = { leidos: 0, procesados: 0, acciones: {}, atencion: [], detalle: [] };
    const cuenta = (accion: string) => { res.acciones[accion] = (res.acciones[accion] || 0) + 1; };

    // Desde cuándo mirar: lo último registrado menos 2 días (por si un correo llegó tarde).
    let desde = opts.desde;
    if (!desde) {
        const { data } = await supabase.from("mail_import_log").select("received_at").order("received_at", { ascending: false }).limit(1).maybeSingle();
        const ult = (data as { received_at?: string } | null)?.received_at;
        desde = ult ? new Date(Date.parse(ult) - 2 * 86400_000).toISOString().slice(0, 10) : ARRANQUE_POR_DEFECTO;
    }

    // Apartamentos por slug.
    const { data: apts, error: aErr } = await supabase.from("apartments").select("id, slug, name");
    if (aErr) throw new Error(`apartments: ${aErr.message}`);
    const aptPorSlug = new Map((apts || []).map((a: { id: number; slug: string; name: string }) => [a.slug, a]));

    // Explicit timeouts: imapflow's default socketTimeout is 5 min, longer than the task's
    // maxDuration (120 s). On 24-sep a stalled IMAP socket let the run hang until Trigger.dev
    // killed it (MAX_DURATION_EXCEEDED). Now a stall fails fast and the retry (or the next
    // 10-min pass) picks the mail up; idempotent by Message-ID.
    const client = new ImapFlow({
        host: "imap.gmail.com", port: 993, secure: true, auth: { user, pass }, logger: false,
        connectionTimeout: 20_000, greetingTimeout: 15_000, socketTimeout: 45_000,
    });
    // The per-operation timeouts above do not cap the WHOLE pass: on 15 and 18-oct-2026 (with them in place)
    // several slow Gmail steps added up past 120 s. A single clock closes the connection at 95 s; the pass then
    // ends cleanly (no MAX_DURATION_EXCEEDED) and the next one, 10 min later, picks up what was left.
    let cortada = false;
    const reloj = setTimeout(() => { cortada = true; client.close(); }, opts.limiteMs ?? LIMITE_PASADA_MS);
    try {
    await client.connect();
    try {
        // Carpeta «Todos» de Gmail (nombre según idioma): la que tiene special-use \All.
        const carpetas = await client.list();
        const todos = carpetas.find((c) => c.specialUse === "\\All")?.path || "INBOX";
        const lock = await client.getMailboxLock(todos);
        try {
            const uids = await client.search(
                { since: new Date(desde + "T00:00:00Z"), or: REMITENTES_IMAP.map((from) => ({ from })) },
                { uid: true },
            );
            const candidatos = (uids || []).sort((a, b) => a - b);
            log(`[misterplan-correo] ${candidatos.length} correos desde ${desde} en ${todos}`);

            // Message-IDs ya registrados (solo los de la ventana, para no traer la tabla entera).
            const { data: yaVistos } = await supabase.from("mail_import_log").select("message_id").gte("received_at", desde);
            const vistos = new Set((yaVistos || []).map((r: { message_id: string }) => r.message_id));

            // Primero las cabeceras (una sola pasada IMAP), luego el cuerpo de los
            // que toca: no se pueden encadenar comandos dentro de la iteración.
            type Cab = { uid: number; envelope: FetchMessageObject["envelope"]; size?: number };
            const cabeceras: Cab[] = [];
            if (candidatos.length > 0) {
                for await (const m of client.fetch(candidatos, { uid: true, envelope: true, size: true }, { uid: true })) {
                    cabeceras.push({ uid: m.uid, envelope: m.envelope, size: m.size });
                }
            }

            let n = 0;
            for (const msg of cabeceras) {
                if (cortada) break;
                const env_ = msg.envelope;
                const from = (env_?.from || []).map((f) => `${f.name || ""} <${f.address || ""}>`).join(", ");
                const ine = (env_?.from || []).some((f) => esDelIne(f.address));
                if (!ine && !REMITENTE.test(from)) continue;
                const messageId = env_?.messageId || `uid-${msg.uid}@${user}`;
                if (vistos.has(messageId)) continue;
                res.leidos++;
                if (opts.limite && n >= opts.limite) break;
                n++;

                if (ine) {
                    // Not a booking: registered as «ine» and the database raises the alert (0090). Only the plain fields are kept.
                    const asunto = env_?.subject || "";
                    const c = (msg.size ?? 0) > TAMANO_MAX_BYTES ? null : await client.fetchOne(String(msg.uid), { uid: true, source: true }, { uid: true });
                    const cuerpo = c && c.source ? (await simpleParser(c.source)).text || "" : "";
                    const detail = { ...leerCorreoIne(asunto, cuerpo) };
                    cuenta("avisada");
                    res.procesados++;
                    res.detalle.push({ uid: msg.uid, asunto, kind: "ine", action: "avisada", detail });
                    log(`[misterplan-correo] ${asunto} → INE`);
                    if (!dryRun) {
                        const { error } = await supabase.from("mail_import_log").insert({
                            message_id: messageId, mail_uid: msg.uid, received_at: (env_?.date || new Date()).toISOString(), subject: asunto,
                            sender: from, kind: "ine", action: "avisada", detail, necesita_atencion: false,
                        });
                        if (error) log(`[misterplan-correo] no se pudo registrar ${messageId}: ${error.message}`);
                    }
                    continue;
                }

                if ((msg.size ?? 0) > TAMANO_MAX_BYTES) {
                    // Too big to be a MisterPlan notice: registered for a person to look at, never downloaded.
                    const asunto = env_?.subject || "";
                    const fila = {
                        message_id: messageId, mail_uid: msg.uid, received_at: (env_?.date || new Date()).toISOString(), subject: asunto,
                        sender: from, kind: "otro", action: "ignorada", necesita_atencion: true,
                        detail: { motivo: "demasiado_grande", bytes: msg.size },
                    };
                    cuenta("ignorada");
                    res.procesados++;
                    res.atencion.push({ asunto, motivo: `correo de ${msg.size} bytes sin leer (máximo ${TAMANO_MAX_BYTES})` });
                    log(`[misterplan-correo] ${asunto} → demasiado grande (${msg.size} bytes), sin leer ⚠️`);
                    if (!dryRun) {
                        const { error } = await supabase.from("mail_import_log").insert(fila);
                        if (error) log(`[misterplan-correo] no se pudo registrar ${messageId}: ${error.message}`);
                    }
                    continue;
                }

                const full = await client.fetchOne(String(msg.uid), { uid: true, source: true }, { uid: true });
                if (!full || !full.source) continue;
                const parsed = await simpleParser(full.source);
                const cuerpo = String(parsed.html || parsed.text || "");
                const asunto = parsed.subject || env_?.subject || "";
                const recibido = (parsed.date || env_?.date || new Date()).toISOString();

                const p = parsearCorreoMisterPlan(asunto, cuerpo);
                const fila: Record<string, unknown> = {
                    message_id: messageId, mail_uid: msg.uid, received_at: recibido, subject: asunto, sender: from,
                    kind: p.kind, channel: p.channel ?? null, locator: p.locator ?? null, misterplan_ref: p.misterplanRef ?? null,
                    booking_id: null, action: "ignorada", detail: {}, necesita_atencion: false,
                };
                try {
                    const r = await procesar(supabase, aptPorSlug, p, recibido, dryRun);
                    Object.assign(fila, r);
                } catch (e) {
                    fila.action = "error";
                    fila.necesita_atencion = true;
                    fila.detail = { error: (e as Error).message, parsed: p };
                }
                if (p.warnings.length) fila.detail = { ...(fila.detail as object), warnings: p.warnings };
                cuenta(String(fila.action));
                res.procesados++;
                res.detalle.push({ uid: msg.uid, asunto, kind: p.kind, action: fila.action, booking_id: fila.booking_id, locator: p.locator, ref: p.misterplanRef, nombre: p.guestName, fechas: p.checkIn && `${p.checkIn}→${p.checkOut}`, apto: p.apartment, total: p.total, atencion: fila.necesita_atencion, detail: fila.detail });
                if (fila.necesita_atencion) res.atencion.push({ asunto, motivo: JSON.stringify(fila.detail).slice(0, 300) });
                log(`[misterplan-correo] ${asunto} → ${fila.action}${fila.necesita_atencion ? " ⚠️" : ""}`);

                if (!dryRun) {
                    const { error } = await supabase.from("mail_import_log").insert(fila);
                    if (error) log(`[misterplan-correo] no se pudo registrar ${messageId}: ${error.message}`);
                }
            }
        } finally { lock.release(); }
    } finally { await client.logout().catch(() => {}); }
    } catch (e) {
        if (!cortada) throw e;
    } finally {
        clearTimeout(reloj);
    }
    if (cortada) {
        res.cortada = true;
        log(`[misterplan-correo] cortada por tiempo tras ${res.procesados} procesados: la siguiente pasada recoge el resto`);
    }

    if (!dryRun && res.atencion.length) {
        await avisar(user, pass, res.atencion, log);
    }
    return res;
}

// ---------------------------------------------------------------------------
type Apt = { id: number; slug: string; name: string };
type Accion = { action: string; booking_id: number | null; detail: Record<string, unknown>; necesita_atencion: boolean };

async function procesar(sb: SupabaseClient, apts: Map<string, Apt>, p: CorreoParseado, recibido: string, dryRun: boolean): Promise<Accion> {
    const ok = (action: string, booking_id: number | null, detail: Record<string, unknown> = {}): Accion => ({ action, booking_id, detail, necesita_atencion: false });
    const ojo = (action: string, booking_id: number | null, detail: Record<string, unknown>): Accion => ({ action, booking_id, detail, necesita_atencion: true });

    if (p.kind === "otro") return ok("ignorada", null, { motivo: "no es un aviso de reserva" });
    if (p.kind === "pre_reserva") return ok("ignorada", null, { motivo: "pre-reserva sin pago: se espera la confirmación", ref: p.misterplanRef, nombre: p.guestName, fechas: `${p.checkIn}→${p.checkOut}`, apto: p.apartment, total: p.total });

    // ---- cancelación desde Booking ------------------------------------------
    if (p.kind === "cancelacion_booking") {
        if (!p.locator) return ojo("error", null, { motivo: "cancelación sin localizador" });
        const viva = await porLocalizador(sb, p.locator);
        if (!viva) return ok("ignorada", null, { motivo: "cancelación de una reserva que no estaba en el sistema", locator: p.locator, nombre: p.guestName, fechas: `${p.checkIn}→${p.checkOut}` });
        if (viva.status === "cancelled") return ok("ya_existia", viva.id, { motivo: "ya estaba cancelada" });
        if (!dryRun) {
            const { error } = await sb.from("guest_bookings").update({
                status: "cancelled", updated_at: new Date().toISOString(),
                internal_notes: `${viva.internal_notes ?? ""}\n${notaCancelada("booking", new Date(recibido))}`.trim(),
            }).eq("id", viva.id);
            if (error) throw new Error(error.message);
            // A multi-unit booking also frees the other units it was holding.
            await sb.from("blocked_dates").delete().like("external_uid", `misterplan-extra:${viva.id}:%`);
            await sb.from("channel_sync_conflicts").update({ resolved_at: new Date().toISOString(), resolution: "La reserva se canceló en Booking (aviso de MisterPlan)." }).eq("conflicting_booking_id", viva.id).is("resolved_at", null);
        }
        return ok("cancelada", viva.id, { locator: p.locator, nombre: viva.guest_name, fechas: `${viva.check_in}→${viva.check_out}` });
    }

    // ---- lo demás crea o modifica: hace falta apartamento y fechas -------------
    const apt = p.apartment ? apts.get(p.apartment) : undefined;
    if (!apt) return ojo("error", null, { motivo: "apartamento no reconocido", texto: p.apartment, parsed: resumen(p) });
    if (!p.checkIn || !p.checkOut) return ojo("error", null, { motivo: "faltan fechas", parsed: resumen(p) });

    // ¿Ya existe? Por localizador del canal, por referencia de MisterPlan, o misma persona en las mismas fechas.
    let existente = p.locator ? await porLocalizador(sb, p.locator) : null;
    if (!existente && p.misterplanRef) existente = await porLocalizador(sb, p.misterplanRef); // «MisterPlan 1-…» o «RuralCloud_V2 / MisterPlan 1-…»
    if (!existente && p.guestName) existente = await porPersonaYFechas(sb, apt.id, p.guestName, p.checkIn, p.checkOut);

    if (p.kind === "modificacion_booking") {
        if (!existente) {
            // Una modificación de algo que no teníamos: se apunta como nueva con lo que trae.
            return crear(sb, apts, apt, p, recibido, dryRun, "modificación de una reserva que no estaba: creada con los datos nuevos");
        }
        const cambios: Record<string, unknown> = {};
        if (existente.check_in !== p.checkIn) cambios.check_in = p.checkIn;
        if (existente.check_out !== p.checkOut) cambios.check_out = p.checkOut;
        if (p.total != null && Number(existente.total_price) !== p.total) cambios.total_price = p.total;
        if (p.pax && existente.pax_count !== p.pax) cambios.pax_count = p.pax;
        if (existente.apartment_id !== apt.id) cambios.apartment_id = apt.id;
        if (Object.keys(cambios).length === 0) return ok("ya_existia", existente.id, { motivo: "modificación sin cambios respecto a lo apuntado" });
        if (!dryRun) {
            const choque = await solape(sb, apt.id, p.checkIn, p.checkOut, existente.id);
            if (choque) return ojo("error", existente.id, { motivo: "las fechas nuevas chocan con otra reserva viva", choque, cambios });
            const { error } = await sb.from("guest_bookings").update({
                ...cambios, updated_at: new Date().toISOString(),
                internal_notes: `${existente.internal_notes ?? ""}\n${notaCambios("booking", cambios, (id) => [...apts.values()].find((x) => x.id === id)?.name ?? "otro apartamento", new Date(recibido))}`.trim(),
            }).eq("id", existente.id);
            if (error) throw new Error(error.message);
        }
        return ok("modificada", existente.id, { cambios });
    }

    // reserva de canal o confirmación del motor web
    if (existente) {
        // Enlazar: si la apuntaron a mano sin localizador, se le pone; y se completan correo/teléfono si faltaban.
        const cambios: Record<string, unknown> = {};
        if (p.locator && !existente.external_locator) cambios.external_locator = p.locator;
        if (p.guestEmail && (!existente.guest_email || /@example\.invalid$|@tiojosemaria\.local$|\*/.test(existente.guest_email))) cambios.guest_email = p.guestEmail;
        if (p.guestPhone && !existente.guest_phone) cambios.guest_phone = p.guestPhone;
        if (Object.keys(cambios).length === 0) return ok("ya_existia", existente.id, { nombre: existente.guest_name });
        if (!dryRun) {
            const { error } = await sb.from("guest_bookings").update({ ...cambios, updated_at: new Date().toISOString(),
                internal_notes: `${existente.internal_notes ?? ""}\n${notaCompletada(Object.keys(cambios), new Date(recibido))}`.trim() }).eq("id", existente.id);
            if (error) throw new Error(error.message);
        }
        return ok("enlazada", existente.id, { cambios });
    }
    return crear(sb, apts, apt, p, recibido, dryRun);
}

function resumen(p: CorreoParseado) {
    return { ref: p.misterplanRef, locator: p.locator, canal: p.channelLabel, nombre: p.guestName, fechas: `${p.checkIn}→${p.checkOut}`, apto: p.apartment, pax: p.pax, total: p.total, paid: p.paid };
}

async function crear(sb: SupabaseClient, apts: Map<string, Apt>, apt: Apt, p: CorreoParseado, recibido: string, dryRun: boolean, nota = ""): Promise<Accion> {
    const choque = await solape(sb, apt.id, p.checkIn!, p.checkOut!, null);
    if (choque) return { action: "error", booking_id: null, necesita_atencion: true, detail: { motivo: "las fechas chocan con otra reserva viva del sistema (no se crea: hay que mirar cuál vale)", choque, parsed: resumen(p) } };

    const canal = p.channel || "otro";
    const esCanal = canal !== "web";
    const semilla = p.locator ? `${canal}:${p.locator}` : `misterplan:${p.misterplanRef}`;
    const ahora = new Date().toISOString();
    const fecha = new Date(recibido).toLocaleDateString("es-ES");
    const comision = canal === "booking" && p.total ? Math.round(p.total * 0.17 * 100) / 100 : null;

    const fila: Record<string, unknown> = {
        apartment_id: apt.id,
        guest_name: p.guestName,
        guest_email: p.guestEmail || PLACEHOLDER_EMAIL,
        guest_phone: p.guestPhone || null,
        pax_count: p.pax || 2,
        check_in: p.checkIn, check_out: p.checkOut,
        total_price: p.total ?? null,
        // Una estancia que ya terminó entra como completada (historia), no como confirmada.
        status: p.checkOut! < new Date().toISOString().slice(0, 10) ? "completed" : "confirmed",
        // `source` = por dónde entró la fila en NUESTRO sistema (web / manual /
        // <canal iCal> / test). Estas las crea este job leyendo el correo de
        // MisterPlan; dejarlas en 'manual' hacía creer que las tecleó alguien.
        source: "misterplan-correo",
        channel: canal,
        external_locator: p.locator || (p.misterplanRef ? `MisterPlan ${p.misterplanRef}` : null),
        payment_method: canal === "booking" ? "booking" : canal === "airbnb" ? "ota" : canal === "web" ? "transferencia" : null,
        payment_holder: canal === "airbnb" ? "Airbnb" : null,
        vcc_chargeable_from: p.vccChargeableFrom || null,
        commission_amount: comision ?? 0,
        payment_status: "pending",
        booking_code: await codigoReserva(semilla),
        created_by: "importacion-misterplan-correo",
        // Nota en llano para la familia (5-nov-2026): sin «Traída del aviso… (leído el…)», sin el relleno de
        // Booking como si fuera del huésped y sin cortar palabras. De dónde salió queda en mail_import_log.
        internal_notes: notaFamilia({
            canal, locator: p.locator, misterplanRef: p.misterplanRef, total: p.total, nights: p.nights, pax: p.pax,
            paid: p.paid, vccChargeableFrom: p.vccChargeableFrom, comision, arrivalTime: p.arrivalTime,
            comments: p.comments, nota,
            apartamentos: p.otherApartments?.length ? [apt.name, ...p.otherApartments.map((s) => apts.get(s)?.name ?? s)] : undefined,
        }),
    };
    if (esCanal) for (const f of EMAIL_FLAGS_CANAL) fila[f] = ahora;
    else fila.confirmation_email_sent_at = ahora;

    if (dryRun) return { action: "creada", booking_id: null, necesita_atencion: false, detail: { dryRun: true, fila: { ...fila, internal_notes: undefined } } };

    const { data, error } = await sb.from("guest_bookings").insert(fila).select("id").single();
    if (error) throw new Error(`insert guest_bookings: ${error.message}`);
    const id = (data as { id: number }).id;

    // Una estancia que YA TERMINÓ cuando se trae es historia (informes, INE),
    // no una reserva viva: su cobro pasó antes de este sistema, por la vía de
    // entonces (tarjeta virtual de Booking, transferencia...). Se apunta como
    // cobrada con la fecha de salida y la nota dice de dónde sale; si no, el
    // panel de la madre le pide dinero de gente que se fue hace meses (visto
    // por Jesús el 17-sep-2026 con 12 estancias de Booking de mayo a agosto).
    const yaTerminada = fila.status === "completed";
    if (yaTerminada && p.total && p.total > 0) {
        const { error: pErr } = await sb.from("booking_payments").insert({
            booking_id: id, amount: p.total, method: esCanal ? (canal === "booking" ? "booking" : "ota") : "transferencia",
            paid_on: p.checkOut,
            note: "Estancia anterior a este sistema, traída de MisterPlan como historia: el cobro se hizo entonces por la vía de la época. Apuntado para cerrarla, no es un cobro registrado aquí.",
            created_by: "importacion-misterplan-correo",
        });
        if (pErr) return { action: "creada", booking_id: id, necesita_atencion: true, detail: { motivo: `estancia terminada creada pero no se pudo cerrar su cobro: ${pErr.message}` } };
    } else if (canal === "web" && p.paid && p.paid > 0) {
        const { error: pErr } = await sb.from("booking_payments").insert({
            booking_id: id, amount: p.paid, method: "transferencia", paid_on: recibido.slice(0, 10),
            note: "Anticipo que consta pagado en la confirmación de MisterPlan; fecha = la del correo", created_by: "importacion-misterplan-correo",
        });
        if (pErr) return { action: "creada", booking_id: id, necesita_atencion: true, detail: { motivo: `reserva creada pero el cobro no se pudo apuntar: ${pErr.message}` } };
    }
    // Airbnb: si ya hay un bloqueo del iCal con exactamente esas noches, se enlaza por UID
    // para que el importador de canales la reconozca como el mismo evento.
    if (canal === "airbnb") {
        const { data: bloq } = await sb.from("blocked_dates").select("id, external_uid").eq("apartment_id", apt.id).eq("source", "airbnb")
            .eq("start_date", p.checkIn!).eq("end_date", new Date(Date.parse(p.checkOut! + "T00:00:00Z") - 86400_000).toISOString().slice(0, 10));
        if (bloq && bloq.length === 1 && bloq[0].external_uid) {
            await sb.from("guest_bookings").update({ external_uid: bloq[0].external_uid }).eq("id", id);
        }
    }
    // Other units of the same booking (Booking sells several in one go): each one is closed with a block tied
    // to this booking, so it cannot be sold twice even without MisterPlan closing it on the portals.
    const otros = await cerrarOtrosApartamentos(sb, apts, id, fila.booking_code as string, p);
    if (otros.choques.length) return { action: "creada", booking_id: id, necesita_atencion: true, detail: { motivo: `reserva de varios apartamentos: ${otros.choques.join(", ")} ya tenía otra reserva esas noches`, ...resumen(p) } };
    return { action: "creada", booking_id: id, necesita_atencion: false, detail: { ...resumen(p), otros: otros.cerrados } };
}

/** external_uid of the block that holds another unit of booking `id`. */
export const uidOtroApto = (id: number, slug: string) => `misterplan-extra:${id}:${slug}`;

async function cerrarOtrosApartamentos(sb: SupabaseClient, apts: Map<string, Apt>, id: number, codigo: string, p: CorreoParseado) {
    const cerrados: string[] = [], choques: string[] = [];
    for (const slug of p.otherApartments ?? []) {
        const otro = apts.get(slug);
        if (!otro) continue;
        const { data: ya } = await sb.from("blocked_dates").select("id").eq("external_uid", uidOtroApto(id, slug)).limit(1);
        if (ya && ya.length) { cerrados.push(otro.name); continue; }
        if (await solape(sb, otro.id, p.checkIn!, p.checkOut!, null)) { choques.push(otro.name); continue; }
        const { error } = await sb.from("blocked_dates").insert({
            apartment_id: otro.id, start_date: p.checkIn,
            end_date: new Date(Date.parse(p.checkOut! + "T00:00:00Z") - 86400_000).toISOString().slice(0, 10),
            source: "misterplan-correo", external_uid: uidOtroApto(id, slug), external_kind: "reserved",
            reason: `Ocupado por la reserva ${codigo} (${p.guestName ?? "huésped"}), que es de varios apartamentos`,
        });
        if (error) choques.push(`${otro.name} (no se pudo cerrar: ${error.message})`);
        else cerrados.push(otro.name);
    }
    return { cerrados, choques };
}

type Reserva = { id: number; apartment_id: number; guest_name: string; guest_email: string | null; guest_phone: string | null; check_in: string; check_out: string; status: string; total_price: number | string | null; pax_count: number | null; external_locator: string | null; internal_notes: string | null };
const COLS = "id, apartment_id, guest_name, guest_email, guest_phone, check_in, check_out, status, total_price, pax_count, external_locator, internal_notes";

async function porLocalizador(sb: SupabaseClient, locator: string, exacto = false): Promise<Reserva | null> {
    let q = sb.from("guest_bookings").select(COLS);
    q = exacto ? q.eq("external_locator", locator) : q.or(`external_locator.eq.${locator},external_locator.ilike.%${locator}%`);
    const { data } = await q.order("id", { ascending: false }).limit(5);
    const filas = (data || []) as Reserva[];
    return filas.find((r) => r.status !== "cancelled") || filas[0] || null;
}

async function porPersonaYFechas(sb: SupabaseClient, aptId: number, nombre: string, ci: string, co: string): Promise<Reserva | null> {
    const { data } = await sb.from("guest_bookings").select(COLS).eq("apartment_id", aptId).eq("check_in", ci).eq("check_out", co).neq("status", "cancelled").limit(5);
    const primera = nombre.trim().split(/\s+/)[0].toLowerCase();
    const filas = (data || []) as Reserva[];
    return filas.find((r) => {
        const n = (r.guest_name || "").toLowerCase();
        return n.includes(primera) || nombre.toLowerCase().includes(n.split(/\s+/)[0]);
    }) || null;
}

async function solape(sb: SupabaseClient, aptId: number, ci: string, co: string, excluir: number | null) {
    let q = sb.from("guest_bookings").select("id, guest_name, check_in, check_out, status, channel").eq("apartment_id", aptId)
        .in("status", ["hold", "pending", "confirmed"]).lt("check_in", co).gt("check_out", ci).neq("source", "test");
    if (excluir) q = q.neq("id", excluir);
    const { data } = await q.limit(3);
    return data && data.length ? data : null;
}

// ---------------------------------------------------------------------------
async function avisar(user: string, pass: string, items: Array<{ asunto: string; motivo: string }>, log: (m: string) => void) {
    const a = (process.env.AVISOS_A || "jesusmartinezpadron@gmail.com").split(",").map((s) => s.trim()).filter(Boolean);
    try {
        const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
        const cuerpo = items.map((i) => `• ${i.asunto}\n   ${i.motivo}`).join("\n\n");
        await t.sendMail({
            from: `Apartamentos TJM (sistema) <${user}>`, to: a,
            subject: `[TJM] ${items.length} aviso(s) de MisterPlan que no he sabido apuntar`,
            text: `El job misterplan-correo ha leído estos correos y no ha podido apuntarlos solo:\n\n${cuerpo}\n\nQuedan marcados en mail_import_log con necesita_atencion = true. Míralo en el panel completo o en la base.`,
        });
        log(`[misterplan-correo] aviso enviado a ${a.join(", ")}`);
    } catch (e) {
        log(`[misterplan-correo] no se pudo enviar el aviso: ${(e as Error).message}`);
    }
}
