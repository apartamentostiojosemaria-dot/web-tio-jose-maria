// The calendar plus, under it, what is picked in words, and the two date boxes for whoever prefers to type.
// Under and not over: a text that changes must never move the days from under the finger.

import React, { useId, useState } from 'react';
import { Boton, Campo, claseInput, hoyISO } from '../ui';
import ElegirDias from './ElegirDias';
import { esDia, masDias, valorDe, frase } from './dias';

// The two buttons in one line on a phone.
const ENTRAN = 'max-sm:flex-1 max-sm:px-2! whitespace-nowrap';

export default function ElegirTramo({
    desde, hasta, onCambio, onDesde, onHasta, marcas, min, estancia = false,
    etiquetaDesde = 'Primer día', etiquetaHasta = 'Último día', idDesde, idHasta, obligatorio = false,
}) {
    const [escribir, setEscribir] = useState(false);
    const propio = useId();
    const id1 = idDesde || `${propio}-desde`;
    const id2 = idHasta || `${propio}-hasta`;

    // Only the arrival picked leaves the departure box empty: nothing is looked up until there is one.
    const deCalendario = (v) => onCambio({
        desde: v?.d1 || '',
        hasta: !v || (estancia && v.d1 === v.d2) ? '' : v.d2,
    });
    const minHasta = esDia(desde) ? (estancia ? masDias(desde, 1) : desde) : min;

    return (
        <div className="w-full min-w-0 space-y-3">
            <ElegirDias valor={valorDe(desde, hasta, estancia)} onCambio={deCalendario}
                marcas={marcas} min={min} estancia={estancia} />

            <p role="status" className="text-base font-bold text-text-primary">
                {frase(desde, hasta, estancia, hoyISO().slice(0, 4))}
            </p>

            <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" className={ENTRAN} aria-expanded={escribir} onClick={() => setEscribir((v) => !v)}>
                    Escribir las fechas
                </Boton>
                {(desde || hasta) && (
                    <Boton variante="suave" className={ENTRAN} onClick={() => onCambio({ desde: '', hasta: '' })}>
                        Quitar la selección
                    </Boton>
                )}
            </div>

            {escribir && (
                <div className="grid sm:grid-cols-2 gap-3">
                    <Campo etiqueta={etiquetaDesde} htmlFor={id1} obligatorio={obligatorio} className="mb-0">
                        <input id={id1} type="date" className={claseInput} min={min} value={desde}
                            onChange={(e) => (onDesde ? onDesde(e.target.value) : onCambio({ desde: e.target.value, hasta }))} />
                    </Campo>
                    <Campo etiqueta={etiquetaHasta} htmlFor={id2} obligatorio={obligatorio} className="mb-0">
                        <input id={id2} type="date" className={claseInput} min={minHasta} value={hasta}
                            onChange={(e) => (onHasta ? onHasta(e.target.value) : onCambio({ desde, hasta: e.target.value }))} />
                    </Campo>
                </div>
            )}
        </div>
    );
}
