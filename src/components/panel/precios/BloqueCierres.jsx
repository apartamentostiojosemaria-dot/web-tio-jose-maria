// 5. No alquilar estos días.
// Elige fechas, apartamentos y (si quiere) por qué. Esos días desaparecen
// de la web y de las webs de fuera.
//
// Lo que NO sale aquí: los días que se ocupan solos desde otras webs. No son
// suyos, se sincronizan solos y borrarlos sería un lío. Solo se dice cuántos
// hay, para que no parezca que faltan días sin motivo.

import React, { useState } from 'react';
import { Bloque, Tarjeta, Fila, Campo, Texto, ChipsVarios, Boton, BotonFila, Aviso, Vacio } from './ui';
import { Confirmar } from '../ui';
import { rango, hoy, listaY } from './formato';
import { cerrarDias, quitarCierre, leerCierres } from './datos';
import { recienPuestas } from './deshacer';
import ElegirTramo from '../calendario/ElegirTramo';
import ConCalendario from '../calendario/ConCalendario';
import useOcupadas from '../calendario/useOcupadas';
import { chocan } from '../calendario/ocupadas';

export default function BloqueCierres({ apartamentos, cierres, ocupadosFuera, onActualizar }) {
    const [desde, setDesde] = useState('');
    const [hasta, setHasta] = useState('');
    const [elegidos, setElegidos] = useState([]);
    const [motivo, setMotivo] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [aAbrir, setAAbrir] = useState(null);
    const [abriendo, setAbriendo] = useState(false);
    const [bien, setBien] = useState('');
    const [mal, setMal] = useState('');
    const [puestos, setPuestos] = useState([]);   // lo recién cerrado, para «Deshacer»

    const hoyStr = hoy();
    const nombreDe = (id) => apartamentos.find((a) => a.id === id)?.name || 'Apartamento';
    const todos = elegidos.length === apartamentos.length && apartamentos.length > 0;

    const opciones = apartamentos.map((a) => ({ valor: a.id, etiqueta: a.name }));

    const limpiarAvisos = () => { setBien(''); setMal(''); setPuestos([]); };

    const { ocupadas, listo, fallo } = useOcupadas();
    const seMira = (id) => elegidos.length === 0 || elegidos.includes(id);
    const marcas = [
        ...cierres.filter((c) => seMira(c.apartment_id)).map((c) => ({
            d1: c.start_date, d2: c.end_date, leyenda: 'Ya cerrado',
            nombre: `${nombreDe(c.apartment_id)}${c.reason ? ` · ${c.reason}` : ''}`,
        })),
        ...ocupadas.filter((o) => o.cerradoFuera && seMira(o.apartamentoId)).map((o) => ({
            d1: o.d1, d2: o.d2, leyenda: 'Ya cerrado', nombre: `${nombreDe(o.apartamentoId)} · cerrado desde otra web`,
        })),
        ...ocupadas.filter((o) => !o.cierre && !o.cerradoFuera && seMira(o.apartamentoId)).map((o) => ({
            d1: o.d1, d2: o.d2, aparte: true, leyenda: 'Con reserva',
            nombre: `${nombreDe(o.apartamentoId)} · con reserva`,
        })),
    ];
    // Closing does not cancel what is already sold: it is said before, not found out later.
    const choques = chocan(ocupadas, elegidos, desde, hasta);
    const nombres = (lista) => [...new Set(lista.map((o) => nombreDe(o.apartamentoId)))];
    const conReserva = nombres(choques.gente);
    const conDuda = nombres(choques.dudosas).filter((n) => !conReserva.includes(n));

    async function cerrar() {
        limpiarAvisos();
        if (!desde || !hasta) { setMal('Faltan las fechas.'); return; }
        if (desde > hasta) { setMal('El primer día no puede ser posterior al último.'); return; }
        if (elegidos.length === 0) { setMal('Elige al menos un apartamento.'); return; }
        setGuardando(true);
        try {
            const nuevos = await cerrarDias({
                apartamentoIds: elegidos, desde, hasta, motivo: motivo.trim(), hoyStr,
            });
            onActualizar(nuevos);
            setPuestos(recienPuestas(
                cierres, nuevos,
                (c) => elegidos.includes(c.apartment_id) && c.start_date === desde
                    && c.end_date === hasta && (c.reason || '') === motivo.trim(),
                (c) => c.apartment_id,
            ));
            setBien(todos
                ? `Hecho: ${rango(desde, hasta)} no se alquila nada.`
                : `Hecho. ${listaY(elegidos.map(nombreDe))} ${elegidos.length === 1 ? 'no se alquila' : 'no se alquilan'} ${rango(desde, hasta)}.`);
            setDesde(''); setHasta(''); setElegidos([]); setMotivo('');
        } catch (e) {
            setMal(e.message);
        } finally {
            setGuardando(false);
        }
    }

    // Se pregunta antes, con la cara del panel: abrir unos días es ponerlos
    // otra vez a la venta, aquí y en las webs de fuera.
    function abrir(c) {
        limpiarAvisos();
        setAAbrir(c);
    }

    // One apartment after another: if one fails, the rest are still tried and she is told which stay closed.
    async function deshacer() {
        const filas = puestos;
        limpiarAvisos();
        setBien('Deshaciendo…');
        setGuardando(true);
        let lista = null;
        const fallidos = [];
        for (const c of filas) {
            try { lista = await quitarCierre(c.id, hoyStr); } catch { fallidos.push(c); }
        }
        let quedan = fallidos;
        if (fallidos.length > 0) {
            try {
                lista = await leerCierres(hoyStr);
                quedan = fallidos.filter((c) => lista.some((x) => x.id === c.id));
            } catch { /* could not look again: the ones that failed are reported */ }
        }
        if (lista) onActualizar(lista);
        setGuardando(false);
        if (quedan.length === 0) { setBien('Deshecho.'); return; }
        setBien('');
        setMal(`No he podido deshacerlo todo. ${quedan.length === 1 ? 'Sigue cerrado' : 'Siguen cerrados'} ${rango(quedan[0].start_date, quedan[0].end_date)}: ${listaY(quedan.map((c) => nombreDe(c.apartment_id)))}.`);
    }

    async function confirmarAbrir() {
        const c = aAbrir;
        if (!c) return;
        setAbriendo(true);
        try {
            const nuevos = await quitarCierre(c.id, hoyStr);
            onActualizar(nuevos);
            setBien(`Listo. ${nombreDe(c.apartment_id)} vuelve a estar libre ${rango(c.start_date, c.end_date)}.`);
        } catch (e) {
            setMal(e.message);
        } finally {
            setAbriendo(false);
            setAAbrir(null);
        }
    }

    return (
        <Bloque
            numero="5"
            titulo="No alquilar estos días"
            explicacion="Para obras, para la familia o para lo que sea. Esos días dejan de salir en la web."
        >
            <div className="space-y-4">
                <Tarjeta><ConCalendario calendario={(
                    <ElegirTramo desde={desde} hasta={hasta} min={hoyStr} marcas={marcas}
                        onCambio={(v) => { setDesde(v.desde); setHasta(v.hasta); }} />
                )}>
                    <Campo etiqueta="¿Qué apartamentos?">
                        <div className="space-y-2">
                            <ChipsVarios opciones={opciones} valores={elegidos} onChange={setElegidos} />
                            <button
                                type="button"
                                onClick={() => setElegidos(todos ? [] : apartamentos.map((a) => a.id))}
                                className="text-base font-bold text-rural-700 underline min-h-[44px] px-1"
                            >
                                {todos ? 'Quitar todos' : 'Los cuatro'}
                            </button>
                        </div>
                    </Campo>

                    <Campo etiqueta="¿Por qué? (si quieres)">
                        <Texto value={motivo} onChange={setMotivo} placeholder="Obras, familia…" maxLength={80} />
                    </Campo>

                    {fallo && (
                        <Aviso tono="nota">
                            No he podido mirar las reservas. Antes de cerrar, comprueba en el Calendario que no viene nadie esos días.
                        </Aviso>
                    )}
                    {conReserva.length > 0 && (
                        <Aviso tono="nota">
                            {`Ojo: ${listaY(conReserva)} ya ${conReserva.length === 1 ? 'tiene' : 'tienen'} gente algún día de esos. Cerrar no cancela su reserva.`}
                        </Aviso>
                    )}
                    {conDuda.length > 0 && (
                        <Aviso tono="nota">
                            {`Otra web ya tiene ${listaY(conDuda)} sin alquilar algún día de esos. Puede ser una reserva de Booking: compruébalo antes.`}
                        </Aviso>
                    )}

                    <Boton onClick={cerrar} disabled={guardando || (!listo && !fallo)}>
                        {guardando ? 'Guardando…' : !listo && !fallo ? 'Mirando las reservas…' : 'No alquilar estos días'}
                    </Boton>
                </ConCalendario></Tarjeta>

                {bien && (
                    <Aviso tono="bien" accion={puestos.length > 0 ? { texto: 'Deshacer', onClick: deshacer } : undefined}>
                        {bien}
                    </Aviso>
                )}
                {mal && <Aviso tono="mal">{mal}</Aviso>}

                <div className="space-y-3">
                    <h3 className="font-bold text-text-primary">Días que has cerrado</h3>
                    {cierres.length === 0 && <Vacio>No hay ningún día cerrado.</Vacio>}
                    {cierres.map((c) => (
                        <Fila key={c.id}>
                            <div className="flex-1 min-w-[180px]">
                                <p className="font-bold text-text-primary">{nombreDe(c.apartment_id)}</p>
                                <p className="text-sm text-gray-600">
                                    {rango(c.start_date, c.end_date)}{c.reason ? ` · ${c.reason}` : ''}
                                </p>
                            </div>
                            <BotonFila onClick={() => abrir(c)}>Volver a alquilar</BotonFila>
                        </Fila>
                    ))}

                    {ocupadosFuera > 0 && (
                        <p className="text-xs text-gray-500 leading-snug pt-1">
                            Aparte de esto hay días ocupados desde otra web. Se ponen y se quitan solos; de eso nos encargamos nosotros.
                        </p>
                    )}
                </div>
            </div>

            <Confirmar
                abierta={!!aAbrir}
                tono="normal"
                titulo={aAbrir ? `¿Vuelve a alquilarse ${nombreDe(aAbrir.apartment_id)}?` : ''}
                texto={aAbrir
                    ? `${rango(aAbrir.start_date, aAbrir.end_date)} volverá a poder reservarse, aquí y en las webs de fuera.`
                    : ''}
                textoSi="Sí, volver a alquilarlo"
                textoNo="No, dejarlo cerrado"
                cargando={abriendo}
                onSi={confirmarAbrir}
                onNo={() => setAAbrir(null)}
            />
        </Bloque>
    );
}
