// Nights already taken, as stretches for the calendar. Pure; what reads the database is in useOcupadas.js.
import { masDias } from './dias.js';

const mayor = (a, b) => (a > b ? a : b);
const menor = (a, b) => (a < b ? a : b);

/** Bookings and closed days as one list. The day somebody leaves is free: the last night is the one before. */
export const juntar = (reservas, bloqueos) => [
    ...reservas.map((r) => ({
        apartamentoId: r.apartment_id, d1: r.check_in, d2: masDias(r.check_out, -1),
        reservaId: r.id, salida: r.check_out,
    })),
    ...bloqueos.map((b) => ({
        apartamentoId: b.apartment_id, d1: b.start_date, d2: b.end_date,
        cierre: ['cierre', 'manual'].includes(b.source),
        // Closed from another web: nearly always nobody comes in, but a Booking stay can arrive like this.
        cerradoFuera: !['cierre', 'manual'].includes(b.source) && b.external_kind === 'closed',
    })),
].filter((o) => o.d1 && o.d1 <= o.d2);

/** The stretches in which every one of those apartments is taken at once. */
export const ningunoLibre = (ocupadas, ids) => (ids.length === 0 ? [] : ids.reduce((tramos, id) => {
    const suyas = ocupadas.filter((o) => o.apartamentoId === id);
    return tramos.flatMap((t) => suyas
        .filter((o) => o.d1 <= t.d2 && t.d1 <= o.d2)
        .map((o) => ({ d1: mayor(t.d1, o.d1), d2: menor(t.d2, o.d2) })));
}, [{ d1: '0000-01-01', d2: '9999-12-31' }]));

/** A block that only repeats a booking or a closing of ours that is already in the list. */
const repetido = (o, ocupadas) => !o.reservaId && !o.cierre && ocupadas.some((x) => (x.reservaId || x.cierre)
    && x.apartamentoId === o.apartamentoId && x.d1 <= o.d1 && o.d1 <= x.d2 && o.d2 <= (x.salida || x.d2));

/**
 * What is in the way of closing those days: { gente } bookings of ours and nights sold on other webs,
 * { dudosas } days another web gives as closed, which may be somebody coming.
 */
export const chocan = (ocupadas, ids, desde, hasta) => {
    const dentro = !desde || !hasta ? [] : ocupadas.filter((o) => !o.cierre && ids.includes(o.apartamentoId)
        && o.d1 <= hasta && desde <= o.d2 && !repetido(o, ocupadas));
    return { gente: dentro.filter((o) => !o.cerradoFuera), dudosas: dentro.filter((o) => o.cerradoFuera) };
};
