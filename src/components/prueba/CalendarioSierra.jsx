import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import RamaOlivo from './RamaOlivo';

// The year around the house, told from September as the olive grove does. The olives on the branch ripen with it.
// Dates come from `local_events`; the ones that move every year say so in the text.
// x: where its name sits under the year line, in %. d/h: start and end [month, day]. noche: arrival suggested for the search, [month, day, nights].
const MOMENTOS = [
    {
        id: 'berrea', x: 8, corto: 'La berrea', cuando: 'Del 15 de septiembre al 15 de octubre', titulo: 'Los ciervos braman en la sierra', fruto: 'envero',
        texto: 'Se les oye al amanecer y al caer la tarde en el Parque Natural. Hay salidas con guía para escucharlos de cerca.', d: [9, 15], h: [10, 15], noche: [10, 1, 2],
    },
    {
        id: 'aceituna', x: 25.5, corto: 'La aceituna', cuando: 'De mediados de noviembre a finales de enero', titulo: 'Los olivares se llenan de gente', fruto: 'negra',
        texto: 'Es la recogida, y el aceite sale recién hecho. En la almazara de Hinojares hacen catas guiadas.', d: [11, 15], h: [1, 31], noche: null,
    },
    {
        id: 'anton', x: 39, corto: 'San Antón', cuando: '17 de enero', titulo: 'Hogueras en las calles del pueblo', fruto: 'negra',
        texto: 'La fiesta de invierno de Hinojares, con hogueras y productos de la matanza para todo el que llega.', d: [1, 17], h: [1, 17], noche: [1, 16, 2],
    },
    {
        id: 'marcos', x: 64.7, corto: 'San Marcos', cuando: '25 de abril', titulo: 'El santo sale con flores y trigo', fruto: 'yema',
        texto: 'Es el patrón. San Marcos y San Blas van en procesión y se reparten las tortas bendecidas, marcadas con moldes de madera.', d: [4, 25], h: [4, 25], noche: [4, 24, 2],
    },
    {
        id: 'agosto', x: 95, corto: 'Agosto', cuando: 'Las estrellas, el 12; las fiestas, hacia el 21', titulo: 'Verbenas y noches de estrellas', fruto: 'verde',
        texto: 'Las Perseidas se ven desde el mismo pueblo, sin coger el coche. Una semana después llegan las fiestas del Santo Cristo del Perdón.', d: [8, 12], h: [8, 23], noche: [8, 20, 3],
    },
];
const MESES = ['sep', 'oct', 'nov', 'dic', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago'];
const pct = ([m, d]) => (((m + 3) % 12) + (d - 1) / 31) * (100 / 12);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mas = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const hoy = new Date();
const hoyPct = pct([hoy.getMonth() + 1, hoy.getDate()]);
// What is happening now or comes next in the season.
const inicial = () => {
    const i = MOMENTOS.findIndex((m) => hoyPct <= pct(m.h));
    return i < 0 ? 0 : i;
};
const fechas = (m) => {
    let llegada;
    let noches = 2;
    if (m.noche) {
        llegada = new Date(hoy.getFullYear(), m.noche[0] - 1, m.noche[1]);
        if (llegada <= hoy) llegada = new Date(hoy.getFullYear() + 1, m.noche[0] - 1, m.noche[1]);
        [, , noches] = m.noche;
    } else { // long season: a Friday two weeks from now if it is on, otherwise the first one inside it
        const dentro = hoyPct >= pct(m.d) && hoyPct <= pct(m.h) - 5;
        llegada = dentro ? mas(hoy, 14) : new Date(hoy.getFullYear() + (hoy.getMonth() === 11 ? 1 : 0), m.d[0] - 1, m.d[1]);
        llegada = mas(llegada, (5 - llegada.getDay() + 7) % 7);
    }
    return `/reservar?entrada=${iso(llegada)}&salida=${iso(mas(llegada, noches))}&personas=2`;
};

const CalendarioSierra = () => {
    const [act, setAct] = useState(inicial);
    const m = MOMENTOS[act];
    return (
        <section id="calendario" className="relative overflow-hidden pt-24 md:pt-44" aria-labelledby="cal-t">
            <RamaOlivo fruto={m.fruto} className="absolute hidden md:block left-0 top-32 h-[600px] w-auto -scale-x-100" />
            <RamaOlivo fruto={m.fruto} className="absolute -right-9 top-6 h-[172px] md:right-0 md:top-32 md:h-[600px] w-auto" />
            <div className="relative max-w-[1280px] mx-auto px-5 md:px-20">
                <h2 id="cal-t" className="serif m-0 text-[31px] md:text-[50px] leading-[1.12] font-semibold max-w-[70%] md:max-w-[640px] md:mx-auto md:text-center">
                    Qué pasa en la sierra <span className="italic" style={{ color: 'var(--olive)' }}>cuando vengáis</span>
                </h2>

                <div aria-live="polite" className="mt-10 md:mt-16 md:min-h-[290px] max-w-[640px] md:mx-auto md:text-center">
                    <div key={m.id} className="pp-texto">
                        <p className="m-0 text-[16px] md:text-[18px] font-bold" style={{ color: 'var(--olive)' }}>{m.cuando}</p>
                        <h3 className="serif m-0 mt-3 text-[28px] md:text-[44px] leading-[1.14] font-semibold text-balance">{m.titulo}</h3>
                        <p className="m-0 mt-4 text-[16px] md:text-[19px] leading-[1.7]">{m.texto}</p>
                        <Link to={fechas(m)} className="inline-block mt-5 text-[16px] font-bold underline underline-offset-4" style={{ color: 'var(--olive)' }}>Mirar si hay sitio esos días</Link>
                    </div>
                </div>

                <div className="mt-10 md:mt-12">
                    <div aria-hidden="true" className="relative h-9">
                        <div className="absolute left-0 right-0 top-4 h-[2px]" style={{ background: '#D6CEB8' }} />
                        {MOMENTOS.map((x, i) => {
                            const a = pct(x.d); const w = pct(x.h) - a;
                            return <div key={x.id} className="absolute top-[11px] h-3 rounded-full pp-tramo" style={{ left: `${a}%`, width: `max(12px, ${w}%)`, background: i === act ? '#556B2F' : '#C3C8A6', zIndex: x.id === 'anton' ? 4 : i === act ? 3 : 1, boxShadow: x.id === 'anton' ? '0 0 0 3px var(--cream)' : 'none' }} />;
                        })}
                    </div>
                    <div aria-hidden="true" className="grid grid-cols-12 text-[12px] md:text-[14px]" style={{ color: 'var(--muted)' }}>
                        {MESES.map((x) => <span key={x}>{x}</span>)}
                    </div>
                    <div className="mt-6 flex flex-wrap gap-x-2 gap-y-2 md:block md:relative md:h-14">
                        {MOMENTOS.map((x, i) => (
                            <button key={x.id} type="button" aria-pressed={i === act} onClick={() => setAct(i)}
                                className="pp-hito serif bg-transparent cursor-pointer min-h-[48px] px-3 md:px-2 text-[19px] md:text-[23px] whitespace-nowrap"
                                style={{ '--x': `${x.x}%`, border: 0, borderBottom: `2px solid ${i === act ? '#556B2F' : 'transparent'}`, color: i === act ? 'var(--ink)' : 'var(--muted)', fontStyle: i === act ? 'italic' : 'normal' }}>
                                {x.corto}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default CalendarioSierra;
