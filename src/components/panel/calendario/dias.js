// Days as they are picked on the panel calendar: the logic apart, so that it is tried without a browser.
// Days are always 'YYYY-MM-DD' text; the drawing is in ElegirDias.jsx and ElegirTramo.jsx.

// While a year is being typed the browser already gives dates like 0002 or, with one digit too many, 20270.
export const esDia = (x) => /^20\d\d-\d\d-\d\d$/.test(x || '');

const T = (x) => new Date(`${x}T12:00:00Z`);
export const masDias = (x, n) => { const t = T(x); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
export const diasEntre = (a, b) => Math.round((T(b) - T(a)) / 864e5);
export const ordenar = (a, b) => (a <= b ? { d1: a, d2: b } : { d1: b, d2: a });

/**
 * A tap. Days: one day; with one day alone picked, another tap reaches to it; with several, it starts again.
 * Stay (d1 = arrival, d2 = departure, d1 === d2 = only the arrival): the departure has to be after the arrival.
 */
export const tocar = (valor, x, estancia = false) => {
    const unoSolo = valor && valor.d1 === valor.d2;
    if (unoSolo && (estancia ? x > valor.d1 : x !== valor.d1)) return ordenar(valor.d1, x);
    return { d1: x, d2: x };
};

/** What the calendar shows as picked, from what the two boxes of a form say. */
export const valorDe = (desde, hasta, estancia = false) => {
    if (!esDia(desde)) return null;
    if (estancia) return { d1: desde, d2: esDia(hasta) && hasta > desde ? hasta : desde };
    if (!hasta) return { d1: desde, d2: desde };
    return esDia(hasta) && hasta >= desde ? { d1: desde, d2: hasta } : null;
};

export const lunesDe = (x) => masDias(x, -((T(x).getUTCDay() + 6) % 7));

/** 'YYYY-MM': the month that owns most of the six weeks in sight. */
export const mesDe = (lunes) => {
    const n = {};
    for (let i = 0; i < 42; i++) { const m = masDias(lunes, i).slice(0, 7); n[m] = (n[m] || 0) + 1; }
    return Object.keys(n).reduce((a, b) => (n[b] > n[a] ? b : a));
};

/** The same day of another month, or its last one if that month is shorter. */
export const otroMes = (x, n) => {
    const t = T(`${x.slice(0, 7)}-01`);
    t.setUTCMonth(t.getUTCMonth() + n);
    const mes = t.toISOString().slice(0, 7);
    t.setUTCMonth(t.getUTCMonth() + 1);
    t.setUTCDate(0);
    return `${mes}-${String(Math.min(Number(x.slice(8)), t.getUTCDate())).padStart(2, '0')}`;
};

const LETRAS = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', month: 'long' });
const parte = (x, que) => LETRAS.formatToParts(T(x)).find((p) => p.type === que).value;
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);

export const nombreMes = (mes) => mayuscula(`${parte(`${mes}-01`, 'month')} ${mes.slice(0, 4)}`);

/** 'jueves 7 de enero', for labels and screen readers. The year only when it is not this one. */
export const diaEnPalabras = (x, este) =>
    `${parte(x, 'weekday')} ${Number(x.slice(8))} de ${parte(x, 'month')}${x.slice(0, 4) === este ? '' : ` de ${x.slice(0, 4)}`}`;

/** The two ends of a stretch; the month of the first one is left out when it is the same. */
const extremos = (d1, d2, este) => [
    d1.slice(0, 7) === d2.slice(0, 7)
        ? `${parte(d1, 'weekday')} ${Number(d1.slice(8))}`
        : diaEnPalabras(d1, d1.slice(0, 4) === d2.slice(0, 4) ? d1.slice(0, 4) : este),
    diaEnPalabras(d2, este),
];

const cuantos = (n, uno, varios) => `${n}\u00a0${n === 1 ? uno : varios}`;

const PISTA = 'Arrastra sobre los días, o toca el primero y el último.';
const PISTA_ESTANCIA = 'Arrastra desde el día que entra hasta el día que se va, o toca los dos.';

/** The line under the calendar. `este` is the current year, as text. */
export function frase(desde, hasta, estancia, este) {
    if (!esDia(desde)) return estancia ? PISTA_ESTANCIA : PISTA;
    if (estancia) {
        if (!esDia(hasta)) return `Entra el ${diaEnPalabras(desde, este)}. Ahora toca el día que se va.`;
        if (hasta <= desde) return 'La salida tiene que ser después de la entrada.';
        const [uno, dos] = extremos(desde, hasta, este);
        return `Entra el ${uno} y se va el ${dos} · ${cuantos(diasEntre(desde, hasta), 'noche', 'noches')}`;
    }
    if (!esDia(hasta)) return PISTA;
    if (hasta < desde) return 'El último día no puede ser anterior al primero.';
    const total = cuantos(diasEntre(desde, hasta) + 1, 'día', 'días');
    if (desde === hasta) return `${mayuscula(diaEnPalabras(desde, este))} · ${total}`;
    const [uno, dos] = extremos(desde, hasta, este);
    return `Del ${uno} al ${dos} · ${total}`;
}
