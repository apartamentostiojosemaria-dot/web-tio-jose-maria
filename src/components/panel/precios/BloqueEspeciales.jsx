// 3. Precio especial para unas fechas.
// "Del 10 al 13 de octubre, Lavanda a 150 €". Tres cosas y listo.

import React, { useState } from 'react';
import { Bloque, Tarjeta, Fila, Campo, Cifra, Chips, Boton, BotonFila, Aviso, Vacio } from './ui';
import { Confirmar } from '../ui';
import { rango, euros, aNumero, hoy } from './formato';
import { ponerPrecioEspecial, quitarPrecioEspecial, leerPreciosEspeciales } from './datos';
import { recienPuestas } from './deshacer';
import ElegirTramo from '../calendario/ElegirTramo';
import ConCalendario from '../calendario/ConCalendario';

const TODOS = 'todos';

export default function BloqueEspeciales({ apartamentos, especiales, temporadas = [], onActualizar }) {
    const [desde, setDesde] = useState('');
    const [hasta, setHasta] = useState('');
    const [cual, setCual] = useState(TODOS);
    const [precio, setPrecio] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [aQuitar, setAQuitar] = useState(null);
    const [quitando, setQuitando] = useState(false);
    const [bien, setBien] = useState('');
    const [mal, setMal] = useState('');
    const [puestos, setPuestos] = useState([]);   // el recién puesto, para «Deshacer»

    const hoyStr = hoy();
    const nombreDe = (id) => apartamentos.find((a) => a.id === id)?.name || 'ese apartamento';
    const opciones = [{ valor: TODOS, etiqueta: 'Todos' }, ...apartamentos.map((a) => ({ valor: a.id, etiqueta: a.name }))];

    // Solo los que aún sirven para algo: los que ya pasaron no se enseñan.
    const vigentes = especiales
        .filter((e) => !e.valid_until || e.valid_until >= hoyStr)
        .sort((a, b) => String(a.valid_from).localeCompare(String(b.valid_from)));

    const limpiarAvisos = () => { setBien(''); setMal(''); setPuestos([]); };

    const marcas = [
        ...vigentes
            .filter((e) => cual === TODOS || !e.apartment_id || e.apartment_id === cual)
            .map((e) => ({
                d1: e.valid_from || '0000-01-01', d2: e.valid_until || '9999-12-31', leyenda: 'Con precio especial',
                nombre: `${e.apartment_id ? nombreDe(e.apartment_id) : 'Todos los apartamentos'}${e.night_price != null ? ` · ${euros(e.night_price)} la noche` : ''}`,
            })),
        ...temporadas.map((t) => ({ d1: t.start_date, d2: t.end_date, nombre: 'Temporada alta', aparte: true })),
    ];

    async function deshacer() {
        const [e] = puestos;
        limpiarAvisos();
        setBien('Deshaciendo…');
        setGuardando(true);
        try {
            onActualizar(await quitarPrecioEspecial(e.id));
            setBien('Deshecho.');
        } catch (err) {
            setBien('');
            setMal(err.message);
        } finally {
            setGuardando(false);
        }
    }

    async function poner() {
        limpiarAvisos();
        const n = aNumero(precio);
        if (!desde || !hasta) { setMal('Faltan las fechas.'); return; }
        if (desde > hasta) { setMal('El primer día no puede ser posterior al último.'); return; }
        if (n === null || n <= 0) { setMal('Escribe cuánto quieres cobrar la noche.'); return; }

        const apartamentoId = cual === TODOS ? null : cual;
        const nombre = `${cual === TODOS ? 'Todos' : nombreDe(cual)} ${rango(desde, hasta)}`;
        setGuardando(true);
        try {
            // What there is right now, not what this screen read when it was opened: a price put since then from
            // another phone is changed by the save, and undoing would take it away. Not read: nothing to undo.
            const antes = await leerPreciosEspeciales({ estricto: true }).catch(() => null);
            const nuevos = await ponerPrecioEspecial({ apartamentoId, desde, hasta, precio: n, nombre });
            onActualizar(nuevos);
            // A price on the same days and apartment is changed, not added: then there is nothing to undo.
            setPuestos(!antes ? [] : recienPuestas(antes, nuevos,
                (e) => e.valid_from === desde && e.valid_until === hasta && (e.apartment_id ?? null) === apartamentoId
                    && Number(e.night_price) === n && e.name === nombre));
            setBien(`Puesto: ${rango(desde, hasta)}, ${cual === TODOS ? 'todos los apartamentos se cobran' : `${nombreDe(cual)} se cobra`} a ${euros(n)} la noche.`);
            setDesde(''); setHasta(''); setPrecio(''); setCual(TODOS);
        } catch (e) {
            setMal(e.message);
        } finally {
            setGuardando(false);
        }
    }

    function quitar(e) {
        limpiarAvisos();
        setAQuitar(e);
    }

    async function confirmarQuitar() {
        const e = aQuitar;
        if (!e) return;
        setQuitando(true);
        try {
            const nuevos = await quitarPrecioEspecial(e.id);
            onActualizar(nuevos);
            setBien('Quitado. Esos días vuelven al precio de siempre.');
        } catch (err) {
            setMal(err.message);
        } finally {
            setQuitando(false);
            setAQuitar(null);
        }
    }

    return (
        <Bloque
            numero="3"
            titulo="Precio especial para unas fechas"
            explicacion="Para un puente, una feria o una semana suelta. Manda sobre el precio normal y sobre el de temporada alta."
        >
            <div className="space-y-4">
                <Tarjeta><ConCalendario calendario={(
                    <ElegirTramo desde={desde} hasta={hasta} min={hoyStr} marcas={marcas}
                        onCambio={(v) => { setDesde(v.desde); setHasta(v.hasta); }} />
                )}>
                    <Campo etiqueta="¿Qué apartamento?">
                        <Chips opciones={opciones} valor={cual} onChange={setCual} />
                    </Campo>
                    <Campo etiqueta="Cuánto cuesta la noche esos días">
                        <Cifra value={precio} onChange={setPrecio} />
                    </Campo>
                    <Boton onClick={poner} disabled={guardando}>
                        {guardando ? 'Guardando…' : 'Poner este precio'}
                    </Boton>
                </ConCalendario></Tarjeta>

                {bien && (
                    <Aviso tono="bien" accion={puestos.length > 0 ? { texto: 'Deshacer', onClick: deshacer } : undefined}>
                        {bien}
                    </Aviso>
                )}
                {mal && <Aviso tono="mal">{mal}</Aviso>}

                <div className="space-y-3">
                    <h3 className="font-bold text-text-primary">Precios especiales puestos</h3>
                    {vigentes.length === 0 && <Vacio>Ahora mismo no hay ninguno.</Vacio>}
                    {vigentes.map((e) => (
                        <Fila key={e.id}>
                            <div className="flex-1 min-w-[180px]">
                                <p className="font-bold text-text-primary">
                                    {e.apartment_id ? nombreDe(e.apartment_id) : 'Todos los apartamentos'}
                                    {e.night_price != null && ` · ${euros(e.night_price)} la noche`}
                                </p>
                                <p className="text-sm text-gray-600">{rango(e.valid_from, e.valid_until)}</p>
                            </div>
                            <BotonFila tono="peligro" onClick={() => quitar(e)}>Quitar</BotonFila>
                        </Fila>
                    ))}
                </div>
            </div>

            <Confirmar
                abierta={!!aQuitar}
                titulo="¿Quito este precio especial?"
                texto={aQuitar
                    ? `${rango(aQuitar.valid_from, aQuitar.valid_until)} volverá a cobrarse al precio de siempre.`
                    : ''}
                textoSi="Sí, quitarlo"
                textoNo="No, dejarlo"
                cargando={quitando}
                onSi={confirmarQuitar}
                onNo={() => setAQuitar(null)}
            />
        </Bloque>
    );
}
