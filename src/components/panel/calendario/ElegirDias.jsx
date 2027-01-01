// A calendar to pick days by dragging over them: weeks one after another, not cut by months,
// so a holiday that crosses two is one stroke. Mouse, finger and keyboard.
// With `estancia`, d1 is the day they arrive and d2 the day they leave (d1 === d2: only the arrival).

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { hoyISO } from '../ui';
import {
    esDia, masDias, ordenar, tocar, lunesDe, mesDe, otroMes, nombreMes, diaEnPalabras,
} from './dias';

const SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const CORTO = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', month: 'short' });
const entre = (n, a, b) => Math.min(b, Math.max(a, n));
const primero = (x) => lunesDe(`${x.slice(0, 7)}-01`);

const FLECHA = 'w-12 h-12 shrink-0 flex items-center justify-center rounded-2xl text-rural-700 hover:bg-rural-50 ' +
    'focus:outline-none focus-visible:ring-4 focus-visible:ring-rural-600/30';

export default function ElegirDias({ valor, onCambio, marcas = [], min, estancia = false }) {
    const HOY = hoyISO();
    const [lunes, setLunes] = useState(() => primero(valor?.d1 ?? (min > HOY ? min : HOY)));
    const [foco, setFoco] = useState('');
    const rejilla = useRef(null);
    const gesto = useRef(null);       // what is going on between pressing and letting go
    const enfocar = useRef(false);
    const desde = useRef(lunes); desde.current = lunes;
    const cambia = useRef(onCambio); cambia.current = onCambio;

    const fin = masDias(lunes, 41);
    const mes = mesDe(lunes);
    const dias = Array.from({ length: 42 }, (_, i) => masDias(lunes, i));
    const enfocable = foco >= lunes && foco <= fin ? foco : HOY.slice(0, 7) === mes ? HOY : `${mes}-01`;
    const vedado = (x) => !!min && x < min;
    const acotar = (x) => (vedado(x) ? min : x);

    // Dates typed by hand that are out of sight: the calendar goes to them.
    useEffect(() => {
        if (!gesto.current && valor && (valor.d2 < lunes || valor.d1 > fin)) setLunes(primero(valor.d1));
    }, [valor?.d1, valor?.d2]);

    useLayoutEffect(() => {
        if (!enfocar.current) return;
        enfocar.current = false;
        rejilla.current.querySelector(`[data-dia="${foco}"]`)?.focus();
    }, [foco, lunes]);

    const soltar = (volver) => {
        const g = gesto.current;
        if (!g) return;
        gesto.current = null;
        clearInterval(g.reloj);
        window.removeEventListener('keydown', g.tecla, true);
        if (volver && g.movido) cambia.current(g.antes);
    };
    useEffect(() => () => soltar(), []);

    const llegaA = (dia) => {
        const g = gesto.current;
        const x = acotar(dia);
        if (x === g.actual && g.movido) return;
        g.actual = x;
        g.movido = true;
        setFoco(x);
        cambia.current(ordenar(g.fijo, x));
    };

    const filas = () => {
        const f = rejilla.current.querySelectorAll('[data-semana]');
        return [f[0].getBoundingClientRect(), f[5].getBoundingClientRect()];
    };
    const columna = (x) => { const [a] = filas(); return entre(Math.floor(((x - a.left) / a.width) * 7), 0, 6); };

    /** The day under the pointer; out of the grid, the nearest one. */
    const bajo = (x, y) => {
        const el = document.elementFromPoint(x, y)?.closest('[data-dia]');
        if (el && rejilla.current.contains(el)) return el.dataset.dia;
        const [a, z] = filas();
        return masDias(desde.current, entre(Math.floor(((y - a.top) / (z.bottom - a.top)) * 6), 0, 5) * 7 + columna(x));
    };

    // Held at the bottom (or above the first week) the weeks go by on their own.
    const alBorde = (y) => {
        const g = gesto.current;
        const [a, z] = filas();
        const dir = y > z.bottom - 4 ? 1 : y < a.top ? -1 : 0;
        if (dir === g.dir) return;
        g.dir = dir;
        clearInterval(g.reloj);
        if (!dir) return;
        g.reloj = setInterval(() => {
            if (dir < 0 && min && desde.current <= lunesDe(min)) return;
            desde.current = masDias(desde.current, dir * 7);
            setLunes(desde.current);
            llegaA(masDias(desde.current, (dir > 0 ? 35 : 0) + columna(g.x)));
        }, 450);
    };

    const baja = (e) => {
        const celda = e.target.closest('[data-dia]');
        if (!celda || !e.isPrimary || e.button !== 0 || gesto.current) return;
        const dedo = e.pointerType === 'touch';
        const x = celda.dataset.dia;
        if (vedado(x)) return;
        if (!dedo) { e.preventDefault(); celda.focus({ preventScroll: true }); }
        // On the grid and not on the day: the day may go out of sight while dragging.
        rejilla.current.setPointerCapture(e.pointerId);
        // Window capture phase: Escape undoes the drag and does not close the sheet around it.
        const tecla = (k) => { if (k.key !== 'Escape') return; k.preventDefault(); k.stopPropagation(); soltar(true); };
        // Dragging one end of what is picked moves that end: the other one stays.
        const fijo = valor && x === valor.d2 ? valor.d1 : valor && x === valor.d1 ? valor.d2 : x;
        gesto.current = { id: e.pointerId, dedo, antes: valor, ancla: x, fijo, actual: x, x0: e.clientX, y0: e.clientY, x: e.clientX, movido: false, dir: 0, tecla };
        window.addEventListener('keydown', tecla, true);
    };

    const mueve = (e) => {
        const g = gesto.current;
        if (!g || e.pointerId !== g.id) return;
        g.x = e.clientX;
        // A finger paints only once it goes sideways: up and down is scrolling the page.
        if (g.dedo && !g.movido) {
            const dx = Math.abs(e.clientX - g.x0);
            if (dx < 8 || dx < Math.abs(e.clientY - g.y0)) return;
        }
        const x = bajo(e.clientX, e.clientY);
        if (g.movido || g.dedo || x !== g.ancla) { llegaA(x); alBorde(e.clientY); }
    };

    const sube = (e) => {
        const g = gesto.current;
        if (!g || e.pointerId !== g.id) return;
        const toque = !g.movido && (!g.dedo || Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 8);
        soltar();
        if (toque) { setFoco(g.ancla); cambia.current(tocar(g.antes, g.ancla, estancia)); }
    };

    const elegirUno = (x) => { if (!vedado(x)) onCambio(tocar(valor, x, estancia)); };

    const tecla = (e) => {
        const x = e.target.dataset.dia;
        if (!x) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFoco(x); elegirUno(x); return; }
        const paso = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        const a = paso ? masDias(x, paso)
            : e.key === 'Home' ? lunesDe(x)
            : e.key === 'End' ? masDias(lunesDe(x), 6)
            : e.key === 'PageUp' ? otroMes(x, -1)
            : e.key === 'PageDown' ? otroMes(x, 1) : '';
        if (!a) return;
        e.preventDefault();
        enfocar.current = true;
        setFoco(a);
        if (e.key === 'PageUp' || e.key === 'PageDown') setLunes(primero(a));
        else if (a < lunes) setLunes(lunesDe(a));
        else if (a > fin) setLunes(masDias(lunesDe(a), -35));
        // With Shift the other end of what is picked stays where it was.
        if (paso && e.shiftKey && !vedado(x)) {
            onCambio(ordenar(valor ? (x === valor.d1 ? valor.d2 : valor.d1) : x, acotar(a)));
        }
    };

    const vistas = marcas.filter((m) => m.d1 <= fin && m.d2 >= lunes);
    const puestas = vistas.filter((m) => !m.aparte);
    const deFuera = vistas.filter((m) => m.aparte);

    return (
        <div className="w-full max-w-[560px] min-w-0">
            <div className="flex items-center gap-1 mb-1">
                <strong aria-live="polite" className="flex-1 min-w-0 text-xl text-text-primary">{nombreMes(mes)}</strong>
                <button type="button" className={FLECHA} aria-label="Mes anterior" title="Mes anterior"
                    onClick={() => setLunes(primero(otroMes(`${mes}-01`, -1)))}>
                    <ChevronLeft size={26} aria-hidden="true" />
                </button>
                <button type="button" className={FLECHA} aria-label="Mes siguiente" title="Mes siguiente"
                    onClick={() => setLunes(primero(otroMes(`${mes}-01`, 1)))}>
                    <ChevronRight size={26} aria-hidden="true" />
                </button>
            </div>

            <div
                ref={rejilla} role="grid" aria-multiselectable="true"
                aria-label={estancia ? 'Elegir el día de entrada y el de salida' : 'Elegir días'}
                className="touch-pan-y select-none [-webkit-touch-callout:none]"
                onPointerDown={baja} onPointerMove={mueve} onPointerUp={sube}
                onPointerCancel={(e) => { if (e.pointerId === gesto.current?.id) soltar(true); }}
                onLostPointerCapture={(e) => { if (e.pointerId === gesto.current?.id) soltar(); }}
                onKeyDown={tecla}
            >
                <div role="row" className="grid grid-cols-7 text-center text-sm font-semibold text-gray-600 py-1">
                    {SEMANA.map((n) => (
                        <span key={n} role="columnheader" aria-label={n} title={n}>{n === 'Miércoles' ? 'X' : n[0]}</span>
                    ))}
                </div>
                {[0, 1, 2, 3, 4, 5].map((s) => (
                    <div key={dias[s * 7]} role="row" data-semana="" className="grid grid-cols-7">
                        {dias.slice(s * 7, s * 7 + 7).map((x) => {
                            const suyas = vistas.filter((m) => m.d1 <= x && x <= m.d2);
                            const nombres = suyas.map((m) => m.nombre).join(', ');
                            const elegido = !!valor && valor.d1 <= x && x <= valor.d2;
                            const uno = x.slice(8) === '01';
                            const clases = [
                                'relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] my-px',
                                'text-[17px] leading-none tabular-nums whitespace-nowrap',
                                'transition-colors duration-150 motion-reduce:transition-none',
                                'focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:z-10',
                                elegido
                                    ? 'bg-rural-600 text-white font-bold focus-visible:outline-white focus-visible:-outline-offset-4'
                                    : [
                                        Number(x.slice(5, 7)) % 2 ? 'bg-rural-100' : 'bg-rural-50',
                                        vedado(x) ? 'text-gray-400' : x < HOY ? 'text-gray-500' : 'text-text-primary',
                                        'focus-visible:outline-rural-600 focus-visible:-outline-offset-2',
                                        !vedado(x) && 'hover:ring-1 hover:ring-inset hover:ring-rural-400',
                                        suyas.some((m) => m.aparte) && 'ed-rayado',
                                    ],
                                vedado(x) ? 'cursor-default' : 'cursor-pointer',
                                x === valor?.d1 && 'rounded-l-2xl',
                                x === valor?.d2 && 'rounded-r-2xl',
                            ];
                            return (
                                <div
                                    key={x} role="gridcell" data-dia={x}
                                    tabIndex={x === enfocable ? 0 : -1}
                                    aria-selected={elegido}
                                    aria-disabled={vedado(x) || undefined}
                                    title={nombres || undefined}
                                    aria-label={[diaEnPalabras(x, HOY.slice(0, 4)), nombres, x === HOY && 'hoy'].filter(Boolean).join(', ')}
                                    className={clases.flat().filter(Boolean).join(' ')}
                                    // A click with no pointer behind it is a screen reader pressing the day.
                                    onClick={(e) => { if (e.detail === 0) elegirUno(x); }}
                                >
                                    <span className={x === HOY ? 'rounded-full border-2 border-current px-1 py-0.5 font-bold' : undefined}>
                                        {Number(x.slice(8))}
                                    </span>
                                    {uno && esDia(x) && (
                                        <span className="text-xs font-bold">{CORTO.format(new Date(`${x}T12:00:00Z`))}</span>
                                    )}
                                    {suyas.some((m) => !m.aparte) && (
                                        <span aria-hidden="true" className="absolute left-1.5 right-1.5 bottom-1 h-0.5 bg-current" />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>

            {(puestas.length > 0 || deFuera.length > 0) && (
                <p className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm text-gray-600">
                    {puestas.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                            <i aria-hidden="true" className="w-5 h-4 rounded-sm border border-rural-200 bg-rural-50 border-b-2 border-b-text-primary" />
                            {puestas[0].leyenda || 'Ya apuntado'}
                        </span>
                    )}
                    {deFuera.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                            <i aria-hidden="true" className="ed-rayado w-5 h-4 rounded-sm border border-rural-200 bg-rural-50" />
                            {deFuera[0].leyenda || deFuera[0].nombre}
                        </span>
                    )}
                </p>
            )}
        </div>
    );
}
