import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Progreso } from './nueva-reserva/piezas';
import Paso1Cuando from './nueva-reserva/Paso1Cuando';
import Paso2Quien from './nueva-reserva/Paso2Quien';
import Paso3Cobro from './nueva-reserva/Paso3Cobro';
import Guardada from './nueva-reserva/Guardada';
import { hoyISO, Aviso } from './ui';
import {
    crearReserva, apuntarCobro, mandarConfirmacion, pedirEnlaceDePago, masUnDia,
} from './nueva-reserva/datos';
import { explicarError, buscarCanal } from './nueva-reserva/textos';
import { useRobotMisterplan } from './robotMisterplan';

// ============================================================
// NuevaReservaPanel — Apuntar reserva
// ============================================================
// Esto es lo que más va a usar la madre de Jesús: hoy lo hace en
// MisterPlan cuando la llaman o le escriben por WhatsApp.
//
// Tres pasos, uno por pantalla, con "Paso N de 3" arriba y el botón de
// atrás siempre a mano:
//   1. Cuándo y dónde  → fechas, cuántos son, qué está libre y a cuánto
//   2. Quién viene     → nombre, teléfono, correo y por dónde le ha llegado
//   3. El dinero       → si ha pagado algo, cómo, y el resumen de todo
//
// Al guardar: se crea la reserva (create_manual_booking), se apunta el
// cobro si lo hay (register_payment) y se le manda el correo de
// confirmación (send-booking-email, plantilla 'confirmation'). El enlace
// para que rellene sus datos NO va ahí: va en el recordatorio de la víspera
// (plantilla 'reminder_24h'), porque la reserva solo se abre al huésped 7
// días antes de entrar (tjm_precheckin_reserva). Si el correo falla, la
// reserva NO se pierde: se guarda igual y se dice en pantalla.
//
// Props del armazón (PanelApp): ir, volver, perfil, params.
// `params` puede traer { fecha, apartamentoId } cuando se llega desde el
// calendario. Al terminar: ir('reserva', { reservaId }).
// ============================================================

const VALORES_INICIALES = {
    // paso 1
    entrada: '',
    salida: '',
    personas: 2,
    apartamentoId: null,
    apartamento: null,     // { id, nombre, plazas, total, porNoche } — lo pone el paso 1
    precio: null,          // lo que se va a cobrar; lo pone el paso 1 al seguir
    precioAMano: null,     // null = el que calcula la base; un número = el que ella ha dicho
    // paso 2
    nombre: '',
    apellidos: '',         // regla del dueño: nombre y apellidos en casillas separadas
    telefono: '',
    email: '',
    canal: '',
    localizador: '',
    comision: '',
    // paso 3
    yaPago: '',            // no | senal | todo
    senal: '',
    forma: '',
    fechaCobro: '',
    notas: '',
};

// Back to step 1 and another price: a commission nobody touched follows it; one typed by hand stays.
const comisionAlDia = ({ canal, comision, precio: antes }, precio) => {
    const suele = buscarCanal(canal)?.comisionSugerida;
    const de = (total) => Math.round((total || 0) * suele) / 100;
    return suele && comision !== '' && Number(comision) === de(antes) ? de(precio) : comision;
};

const NuevaReservaPanel = ({ ir, volver, params = {}, protegerSalida, pasoAtras }) => {
    const robot = useRobotMisterplan();
    const [paso, setPaso] = useState(1);
    const [valores, setValores] = useState(() => ({
        ...VALORES_INICIALES,
        fechaCobro: hoyISO(),
        entrada: params.fecha || '',
        salida: params.fecha ? masUnDia(params.fecha) : '',
        apartamentoId: params.apartamentoId ?? null,
    }));
    const [guardando, setGuardando] = useState(null);       // null | 'normal' | 'enlace'
    const [fallo, setFallo] = useState('');
    const [resultado, setResultado] = useState(null);       // pantalla de "ya está"

    // El apartamento elegido (con su nombre y sus plazas) lo deja el paso 1
    // dentro de `valores`; aquí solo se lee, no se vuelve a pedir a la base.
    const apartamento = valores.apartamento;

    // A medias = ha pasado del paso 1 o ha escrito quién es, y aún no está
    // guardada. Entonces, salir de aquí (menú, «Atrás» del móvil, cerrar la
    // pestaña) pregunta antes: con el teléfono en la oreja es fácil tocar
    // otra cosa y perderlo todo (23-sep).
    const aMedias = !resultado && (paso > 1 || !!(valores.nombre || valores.apellidos || valores.telefono || valores.email));
    useEffect(() => {
        protegerSalida?.(aMedias ? 'Tienes una reserva a medio apuntar. Si sales ahora, se pierde lo que has escrito.' : null);
        if (!aMedias) return undefined;
        const alCerrar = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', alCerrar);
        return () => window.removeEventListener('beforeunload', alCerrar);
    }, [aMedias, protegerSalida]);
    useEffect(() => () => protegerSalida?.(null), [protegerSalida]);

    const cambiar = useCallback((cambios) => {
        setValores((v) => ({ ...v, ...cambios }));
        setFallo('');
    }, []);

    const atras = () => {
        setFallo('');
        if (paso === 1) volver();
        else setPaso((p) => p - 1);
    };

    // El «Atrás» del móvil (y el de la cabecera) vuelve al paso anterior en
    // vez de preguntar si quiere salir. En el paso 1, «Atrás» normal.
    const pasoActual = useRef(paso);
    pasoActual.current = paso;
    const hayResultado = useRef(false);
    hayResultado.current = !!resultado;
    useEffect(() => {
        pasoAtras?.(() => {
            if (hayResultado.current || pasoActual.current <= 1) return false;
            setFallo('');
            setPaso((p) => Math.max(1, p - 1));
            return true;
        });
        return () => pasoAtras?.(null);
    }, [pasoAtras]);

    // Al cambiar de paso, a lo alto: el paso nuevo empieza arriba.
    const primerPaso = useRef(true);
    useEffect(() => {
        if (primerPaso.current) { primerPaso.current = false; return; }
        window.scrollTo({ top: 0 });
    }, [paso, resultado]);

    // ------------------------------------------------------------
    // Guardar de verdad
    // ------------------------------------------------------------
    const guardar = async ({ conEnlace }) => {
        setGuardando(conEnlace ? 'enlace' : 'normal');
        setFallo('');

        const total = Number(valores.precio) || 0;
        const cobrado =
            valores.yaPago === 'todo' ? total :
            valores.yaPago === 'senal' ? Math.min(Number(valores.senal) || 0, total) : 0;
        const correoLimpio = String(valores.email || '').trim().toLowerCase();
        // Two boxes on screen, one field in the database (guest_name).
        const nombreCompleto = [valores.nombre, valores.apellidos].map((t) => String(t || '').trim()).filter(Boolean).join(' ');

        // 1) La reserva
        const creada = await crearReserva({
            apartamentoId: valores.apartamentoId,
            entrada: valores.entrada,
            salida: valores.salida,
            personas: valores.personas,
            nombre: nombreCompleto,
            email: correoLimpio,
            telefono: String(valores.telefono || '').trim(),
            canal: valores.canal,
            precio: total,
            localizador: String(valores.localizador || '').trim(),
            comision: Number(valores.comision) || 0,
            notas: String(valores.notas || '').trim(),
        });

        if (!creada?.ok) {
            setGuardando(null);
            setFallo(explicarError(creada?.error, {
                apartamento: apartamento?.nombre,
                plazas: apartamento?.plazas,
                personas: valores.personas,
            }));
            return;
        }

        // 2) El cobro, si lo hay. Si esto fallara, la reserva ya está guardada:
        //    se avisa, pero no se pierde nada.
        let cobradoDeVerdad = 0;
        let cobroFallido = false;
        if (cobrado > 0) {
            const apunte = await apuntarCobro({
                reservaId: creada.booking_id,
                importe: cobrado,
                forma: valores.forma,
                fecha: valores.fechaCobro || null,
                nota: 'Apuntado al crear la reserva',
            });
            if (apunte?.ok) cobradoDeVerdad = Number(apunte.paid_amount) || cobrado;
            else cobroFallido = true;
        }

        // 3) El correo de confirmación (el enlace de sus datos va en el de la víspera)
        let estadoCorreo = 'sin-correo';
        if (correoLimpio) {
            const enviado = await mandarConfirmacion(creada.booking_code);
            estadoCorreo = enviado.ok ? 'enviado' : 'fallo';
        }

        // 4) El enlace de pago, solo si lo ha pedido
        let enlace = null;
        const pendiente = Math.max(0, total - cobradoDeVerdad);
        if (conEnlace && pendiente > 0) {
            const pedido = await pedirEnlaceDePago({
                codigoReserva: creada.booking_code,
                reservaId: creada.booking_id,
                importe: pendiente,
            });
            enlace = pedido.ok ? { url: pedido.url } : { fallo: pedido.motivo || true };
        }

        setGuardando(null);
        setResultado({
            reservaId: creada.booking_id,
            codigo: creada.booking_code,
            nombre: nombreCompleto || 'Sin nombre',
            apartamento: apartamento?.nombre || 'Apartamento',
            entrada: valores.entrada,
            salida: valores.salida,
            total,
            cobrado: cobradoDeVerdad,
            cobroFallido,
            correo: estadoCorreo,
            enlace,
        });
    };

    // ------------------------------------------------------------
    // Pantalla
    // ------------------------------------------------------------
    if (resultado) {
        return (
            <Guardada
                resultado={resultado}
                alVerReserva={() => ir('reserva', { reservaId: resultado.reservaId })}
                alApuntarOtra={() => {
                    setResultado(null);
                    setPaso(1);
                    setValores({ ...VALORES_INICIALES, fechaCobro: hoyISO() });
                }}
            />
        );
    }

    return (
        <div>
            <Progreso paso={paso} onAtras={atras} />

            {/* Booking y Airbnb solo se enteran de lo que hay en MisterPlan. Si el
                robot está en marcha lo lleva él; si no, hay que apuntarla a mano. */}
            {robot && paso === 1 && (robot.robot ? (
                <Aviso tono="bien" className="mb-5"
                    titulo="Apúntala solo aquí."
                    texto="Al guardarla se cierran solas esas noches en MisterPlan, Booking y Airbnb." />
            ) : (
                <Aviso tono="atencion" className="mb-5"
                    titulo="Apúntala también en MisterPlan."
                    texto="Ahora mismo no se está pasando sola. Si la apuntas solo aquí, Booking y Airbnb siguen vendiendo esas noches." />
            ))}

            {paso === 1 && (
                <Paso1Cuando
                    valores={valores}
                    alCambiar={cambiar}
                    alSeguir={({ precio }) => { cambiar({ precio, comision: comisionAlDia(valores, precio) }); setPaso(2); }}
                />
            )}

            {paso === 2 && (
                <Paso2Quien
                    valores={valores}
                    alCambiar={cambiar}
                    alAtras={atras}
                    alSeguir={() => setPaso(3)}
                />
            )}

            {paso === 3 && (
                <Paso3Cobro
                    valores={valores}
                    apartamento={apartamento}
                    alCambiar={cambiar}
                    alAtras={atras}
                    alGuardar={guardar}
                    guardando={guardando}
                    fallo={fallo}
                />
            )}
        </div>
    );
};

export default NuevaReservaPanel;
