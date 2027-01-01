// Reads the nights already taken, to draw them on the calendar.
// It only helps to see: who decides whether an apartment is free is the database, when saving.

import { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { hoyISO, sinPruebas } from '../ui';
import { juntar } from './ocupadas';

const ESTADOS_QUE_OCUPAN = ['hold', 'pending', 'confirmed'];
const ESPERA = 8000;

// A hold that ran out takes no night (the same as on the Calendar screen).
const sigueViva = (r) => !(r.status === 'hold' && r.expires_at && new Date(r.expires_at).getTime() < Date.now());

/** { ocupadas, apartamentos, listo, fallo }; `fallo` also when it takes too long. `activo` false: nothing is read (a sheet that is closed). */
export default function useOcupadas(activo = true) {
    const [datos, setDatos] = useState({ ocupadas: [], apartamentos: [], listo: false, fallo: false });

    useEffect(() => {
        if (!activo) return undefined;
        let cortado = false;
        const hoy = hoyISO();
        const fallar = () => { if (!cortado) setDatos((d) => ({ ...d, fallo: !d.listo })); };
        const reloj = setTimeout(fallar, ESPERA);
        Promise.all([
            supabase.from('apartments').select('id').eq('is_active', true),
            sinPruebas(supabase.from('guest_bookings')
                .select('id, apartment_id, check_in, check_out, status, expires_at'))
                .in('status', ESTADOS_QUE_OCUPAN).gt('check_out', hoy).order('check_in'),
            supabase.from('blocked_dates').select('apartment_id, start_date, end_date, source, external_kind')
                .gte('end_date', hoy).order('start_date'),
        ]).then(([a, r, b]) => {
            if (cortado) return;
            const mal = Boolean(a.error || r.error || b.error);
            setDatos({
                ocupadas: juntar((r.data || []).filter(sigueViva), b.data || []),
                apartamentos: (a.data || []).map((x) => x.id),
                listo: !mal, fallo: mal,
            });
        }).catch(fallar).finally(() => clearTimeout(reloj));
        return () => { cortado = true; clearTimeout(reloj); };
    }, [activo]);

    return datos;
}
