// ============================================================
// robotMisterplan — ¿se está cerrando solo en MisterPlan?
// ============================================================
// El robot traslada a MisterPlan lo que se apunta o se cierra aquí, y
// MisterPlan cierra Booking y Airbnb (mig. 0087). Esta pieza solo pregunta:
//   · sin reserva  → ¿está el robot en marcha?
//   · con reserva  → ¿cuántas de sus noches ha visto ya cerradas?
// Ante la duda (fallo de red, robot parado) dice que NO: el panel vuelve a
// pedir que se apunte también a mano, que es el lado seguro.
// ============================================================
import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

const CADA = 6000;
const ESPERA_MAXIMA = 10 * 60 * 1000; // lo mismo que tarda en saltar el aviso al móvil

/** null = preguntando · { robot, noches, cerradas, listo, tarde } */
export const useRobotMisterplan = (reservaId = null) => {
    const [estado, setEstado] = useState(null);

    useEffect(() => {
        let vivo = true;
        let reloj;
        const empezo = Date.now();
        const preguntar = async () => {
            const { data, error } = await supabase.rpc('tjm_mp_estado', { p_reserva: reservaId });
            if (!vivo) return;
            const noches = data?.noches ?? 0;
            const listo = !error && noches > 0 && data.cerradas === noches;
            const tarde = Date.now() - empezo > ESPERA_MAXIMA;
            setEstado({ robot: !error && data?.robot === true, noches, cerradas: data?.cerradas ?? 0, listo, tarde });
            if (reservaId && !listo && !tarde) reloj = setTimeout(preguntar, CADA);
        };
        preguntar();
        return () => { vivo = false; clearTimeout(reloj); };
    }, [reservaId]);

    return estado;
};
