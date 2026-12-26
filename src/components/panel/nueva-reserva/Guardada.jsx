import React, { useState } from 'react';
import { CheckCircle2, Copy, Check, PlusCircle } from 'lucide-react';
import { Boton, Aviso, formatoEuro, fechaEnPalabras } from '../ui';
import { Linea } from './piezas';
import { useRobotMisterplan } from '../robotMisterplan';

// ============================================================
// Guardada — la pantalla de "ya está"
// ============================================================
// No se salta sola a la ficha: lo primero que necesita saber es que la
// reserva está guardada, y si algo no ha salido (el correo, el enlace) se
// lo decimos aquí, no en un sitio del que ya se ha ido.
// ============================================================

// Las noches, en Booking y Airbnb. Solo dice «cerradas» cuando el robot ha
// vuelto a leer MisterPlan y las ha visto cerradas.
const CierreEnPortales = ({ reservaId }) => {
    const e = useRobotMisterplan(reservaId);
    if (!e || e.noches === 0) return null;
    if (e.listo) return (
        <Aviso tono="bien" className="mb-4"
            titulo="Esas noches ya están cerradas en MisterPlan"
            texto="Booking y Airbnb dejan de venderlas en unos minutos. No tienes que hacer nada más." />
    );
    if (!e.robot || e.tarde) return (
        <Aviso tono="atencion" className="mb-4"
            titulo="Apúntala también en MisterPlan"
            texto="No se ha pasado sola. Hasta que esté allí, Booking y Airbnb siguen vendiendo esas noches." />
    );
    return (
        <Aviso tono="info" className="mb-4"
            titulo="Cerrando esas noches en Booking y Airbnb…"
            texto="Tarda un par de minutos. Puedes salir de aquí: si algo falla, te llega un aviso al móvil." />
    );
};

const Guardada = ({ resultado, alVerReserva, alApuntarOtra }) => {
    const { reservaId, codigo, nombre, apartamento, entrada, salida, total, cobrado, cobroFallido, correo, enlace } = resultado;
    const [copiado, setCopiado] = useState(false);
    const pendiente = Math.max(0, total - cobrado);

    const copiar = async () => {
        try {
            await navigator.clipboard.writeText(enlace.url);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 3000);
        } catch { /* si el navegador no deja, el enlace se ve igual debajo */ }
    };

    return (
        <div>
            <div className="text-center py-6">
                <span className="w-16 h-16 mx-auto mb-4 rounded-full bg-rural-600 text-white flex items-center justify-center">
                    <CheckCircle2 size={34} aria-hidden="true" />
                </span>
                <h2 className="font-serif text-2xl md:text-3xl font-bold text-text-primary">
                    Reserva guardada
                </h2>
                <p className="text-base text-gray-600 mt-1">
                    Ya está en el calendario. Su número es <strong className="text-text-primary">{codigo}</strong>.
                </p>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-5 mb-5">
                <Linea etiqueta="Quién">{nombre}</Linea>
                <Linea etiqueta="Entra">{fechaEnPalabras(entrada)}</Linea>
                <Linea etiqueta="Sale">{fechaEnPalabras(salida)}</Linea>
                <Linea etiqueta="Dónde">{apartamento}</Linea>
                <Linea etiqueta="Total" fuerte>{formatoEuro(total)}</Linea>
                <Linea etiqueta="Cobrado">{formatoEuro(cobrado)}</Linea>
                <Linea etiqueta="Queda por cobrar" fuerte>{formatoEuro(pendiente)}</Linea>
            </div>

            {/* ---------- Booking y Airbnb ---------- */}
            <CierreEnPortales reservaId={reservaId} />

            {/* ---------- El cobro, si no se ha podido apuntar ---------- */}
            {cobroFallido && (
                <Aviso tono="urgente" className="mb-4"
                    titulo="La reserva está guardada, pero el cobro no se ha apuntado: apúntalo desde la ficha."
                    texto="Toca «Ver la reserva» y luego «Cobrar». Si sigue igual, avisa a Jesús." />
            )}

            {/* ---------- El correo ---------- */}
            {correo === 'enviado' && (
                <Aviso tono="bien" className="mb-4"
                    titulo="Le hemos mandado la confirmación por correo"
                    texto="El enlace para que rellene sus datos le llegará solo la víspera de entrar. Si quieres dárselo antes (se puede desde 7 días antes de entrar), abre la reserva y toca «Datos de la policía»: ahí puedes mandárselo por WhatsApp." />
            )}
            {correo === 'sin-correo' && (
                <Aviso tono="info" className="mb-4"
                    titulo="No se le ha mandado ningún correo"
                    texto="No pusiste su dirección. Si te la da más tarde, apúntala en su ficha de cliente: así le llegará el correo de la víspera con el enlace para sus datos." />
            )}
            {correo === 'fallo' && (
                <Aviso tono="atencion" className="mb-4"
                    titulo="No se ha podido mandar el correo"
                    texto="La reserva está guardada, tranquila. Para que tenga la confirmación, mándale los datos por WhatsApp y avisa a Jesús para que mire el correo." />
            )}

            {/* ---------- El enlace de pago ---------- */}
            {enlace?.url && (
                <div className="rounded-3xl border-2 border-rural-200 bg-rural-50 p-5 mb-4">
                    <p className="font-bold text-lg text-text-primary mb-1">Enlace para que pague</p>
                    <p className="text-base text-gray-700 mb-3">
                        Cópialo y mándaselo por WhatsApp. Cuando pague, se apunta solo.
                    </p>
                    <p className="text-sm break-all bg-white rounded-2xl border border-gray-200 p-3 mb-3">
                        {enlace.url}
                    </p>
                    <Boton variante={copiado ? 'suave' : 'secundario'} ancho
                        icono={copiado ? Check : Copy} onClick={copiar}>
                        {copiado ? 'Copiado' : 'Copiar el enlace'}
                    </Boton>
                </div>
            )}
            {enlace?.fallo && (
                <Aviso tono="atencion" className="mb-4"
                    titulo="El enlace para pagar no se ha podido hacer"
                    texto="La reserva está guardada y el dinero pendiente apuntado. Cóbralo por transferencia o Bizum, o vuelve a pedir el enlace más tarde: en la ficha de la reserva, toca «Cobrar» y luego «Mandarle un enlace para pagar»." />
            )}

            <div className="flex flex-col gap-3 mt-6">
                <Boton ancho tamano="grande" onClick={alVerReserva}>
                    Ver la reserva
                </Boton>
                <Boton ancho variante="secundario" icono={PlusCircle} onClick={alApuntarOtra}>
                    Apuntar otra reserva
                </Boton>
            </div>
        </div>
    );
};

export default Guardada;
