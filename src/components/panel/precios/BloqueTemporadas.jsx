// 2. Temporadas altas: los tramos del año en los que se cobra el precio alto.

import React, { useState } from 'react';
import { Bloque, Tarjeta, Fila, Campo, Texto, Boton, BotonFila, Aviso, Vacio } from './ui';
import { Confirmar } from '../ui';
import { rango, hoy } from './formato';
import { anadirTemporada, quitarTemporada } from './datos';
import { recienPuestas } from './deshacer';
import ElegirTramo from '../calendario/ElegirTramo';
import ConCalendario from '../calendario/ConCalendario';

export default function BloqueTemporadas({ temporadas, onActualizar }) {
    const [abierto, setAbierto] = useState(false);
    const [nombre, setNombre] = useState('');
    const [desde, setDesde] = useState('');
    const [hasta, setHasta] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [aQuitar, setAQuitar] = useState(null);
    const [quitando, setQuitando] = useState(false);
    const [bien, setBien] = useState('');
    const [mal, setMal] = useState('');
    const [puestas, setPuestas] = useState([]);   // la recién añadida, para «Deshacer»

    const hoyStr = hoy();

    // Primero lo que está por venir, que es lo que va a querer tocar.
    // Las que ya pasaron bajan al final, en gris, por si quiere repasarlas.
    const ordenadas = [...temporadas].sort((a, b) => {
        const pasadaA = a.end_date < hoyStr;
        const pasadaB = b.end_date < hoyStr;
        if (pasadaA !== pasadaB) return pasadaA ? 1 : -1;
        return String(a.start_date).localeCompare(String(b.start_date));
    });

    function limpiar() {
        setNombre(''); setDesde(''); setHasta(''); setAbierto(false);
    }

    const limpiarAvisos = () => { setBien(''); setMal(''); setPuestas([]); };

    async function deshacer() {
        const [t] = puestas;
        limpiarAvisos();
        setBien('Deshaciendo…');
        setGuardando(true);
        try {
            onActualizar(await quitarTemporada(t.id));
            setBien('Deshecho.');
        } catch (e) {
            setBien('');
            setMal(e.message);
        } finally {
            setGuardando(false);
        }
    }

    async function anadir() {
        limpiarAvisos();
        if (!nombre.trim()) { setMal('Ponle un nombre, por ejemplo "Semana Santa".'); return; }
        if (!desde || !hasta) { setMal('Faltan las fechas.'); return; }
        if (desde > hasta) { setMal('El primer día no puede ser posterior al último.'); return; }
        setGuardando(true);
        try {
            const nuevas = await anadirTemporada({ nombre: nombre.trim(), desde, hasta });
            onActualizar(nuevas);
            setPuestas(recienPuestas(temporadas, nuevas,
                (t) => t.name === nombre.trim() && t.start_date === desde && t.end_date === hasta));
            setBien(`Añadida. ${nombre.trim()}: ${rango(desde, hasta)} se cobra al precio de temporada alta.`);
            limpiar();
        } catch (e) {
            setMal(e.message);
        } finally {
            setGuardando(false);
        }
    }

    function quitar(t) {
        limpiarAvisos();
        setAQuitar(t);
    }

    async function confirmarQuitar() {
        const t = aQuitar;
        if (!t) return;
        setQuitando(true);
        try {
            const nuevas = await quitarTemporada(t.id);
            onActualizar(nuevas);
            setBien(`Quitada: ${rango(t.start_date, t.end_date)} vuelve al precio de días normales.`);
        } catch (e) {
            setMal(e.message);
        } finally {
            setQuitando(false);
            setAQuitar(null);
        }
    }

    return (
        <Bloque
            numero="2"
            titulo="Temporadas altas"
            explicacion="Los días que caen dentro de una temporada se cobran al precio alto. El resto del año, al normal."
        >
            <div className="space-y-3">
                {temporadas.length === 0 && <Vacio>Todavía no hay ninguna temporada.</Vacio>}

                {ordenadas.map((t) => {
                    const pasada = t.end_date < hoyStr;
                    return (
                        <Fila key={t.id} className={pasada ? 'opacity-50' : undefined}>
                            <div className="flex-1 min-w-[180px]">
                                <p className="font-bold text-text-primary">{t.name}</p>
                                <p className="text-sm text-gray-600">
                                    {rango(t.start_date, t.end_date)}{pasada ? ' · ya pasó' : ''}
                                </p>
                            </div>
                            <BotonFila tono="peligro" onClick={() => quitar(t)}>Quitar</BotonFila>
                        </Fila>
                    );
                })}

                {bien && (
                    <Aviso tono="bien" accion={puestas.length > 0 ? { texto: 'Deshacer', onClick: deshacer } : undefined}>
                        {bien}
                    </Aviso>
                )}
                {mal && <Aviso tono="mal">{mal}</Aviso>}

                {!abierto && <Boton tipo="suave" onClick={() => { setAbierto(true); limpiarAvisos(); }}>Añadir temporada</Boton>}

                {abierto && (
                    <Tarjeta><ConCalendario calendario={(
                        <ElegirTramo desde={desde} hasta={hasta}
                            marcas={temporadas.map((t) => ({ d1: t.start_date, d2: t.end_date, nombre: t.name, leyenda: 'Ya es temporada alta' }))}
                            onCambio={(v) => { setDesde(v.desde); setHasta(v.hasta); }} />
                    )}>
                        <Campo etiqueta="Nombre">
                            <Texto value={nombre} onChange={setNombre} placeholder="Semana Santa" maxLength={60} />
                        </Campo>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Boton onClick={anadir} disabled={guardando}>
                                {guardando ? 'Guardando…' : 'Guardar temporada'}
                            </Boton>
                            <Boton tipo="suave" onClick={limpiar} disabled={guardando}>Dejarlo</Boton>
                        </div>
                    </ConCalendario></Tarjeta>
                )}
            </div>

            <Confirmar
                abierta={!!aQuitar}
                titulo={aQuitar ? `¿Quito "${aQuitar.name}"?` : ''}
                texto={aQuitar
                    ? `${rango(aQuitar.start_date, aQuitar.end_date)} pasará a cobrarse al precio de días normales.`
                    : ''}
                textoSi="Sí, quitarla"
                textoNo="No, dejarla"
                cargando={quitando}
                onSi={confirmarQuitar}
                onNo={() => setAQuitar(null)}
            />
        </Bloque>
    );
}
