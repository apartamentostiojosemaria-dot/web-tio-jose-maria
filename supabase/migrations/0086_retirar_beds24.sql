-- 0086 · Se retira la tubería de Beds24 (2-dic-2026)
-- ====================================================================
-- La cuenta de Beds24 (tiojosemaria, n.º 182120) se canceló el 2-dic-2026 con borrado total.
-- Se sigue con MisterPlan; la decisión 34 (Beds24 como tubería) queda DESCARTADA.
-- El repaso empezó a fallar a las 08:20 UTC con «token 401».
--
-- Se quita la fontanería (crons, disparadores, funciones, llave de Vault y el bloque del
-- vigilante). NO se borran datos: beds24_bookings, beds24_sync_log, beds24_config,
-- beds24_pendientes y apartments.beds24_room_id se quedan como histórico.
-- La función de borde `beds24-sync` se deja como un stub que responde 410 y no hace nada.

-- 1) Tareas programadas
SELECT cron.unschedule(jobname) FROM cron.job WHERE jobname IN ('tjm-beds24-repaso', 'tjm-beds24-reintento');

-- 2) Disparadores en reservas y bloqueos
DROP TRIGGER IF EXISTS beds24_avisar_reservas_alta   ON public.guest_bookings;
DROP TRIGGER IF EXISTS beds24_avisar_reservas_cambio ON public.guest_bookings;
DROP TRIGGER IF EXISTS beds24_avisar_bloqueos_alta   ON public.blocked_dates;
DROP TRIGGER IF EXISTS beds24_avisar_bloqueos_cambio ON public.blocked_dates;

-- 3) Funciones de la tubería
DROP FUNCTION IF EXISTS public.tjm_beds24_avisar();
DROP FUNCTION IF EXISTS public.tjm_beds24_repaso();
DROP FUNCTION IF EXISTS public.tjm_beds24_reintentar();
DROP FUNCTION IF EXISTS public.tjm_beds24_pedir_envio(text);

-- 4) Llave interna en Vault (solo servía para llamar a beds24-sync)
DELETE FROM vault.secrets WHERE name = 'beds24_cron_token';

-- 5) El vigilante deja de mirar Beds24: se quita el bloque «P2 · Beds24 (0081)» de tjm_revisar
--    tal como está en la base (así no se pisa ningún cambio posterior al 0082).
DO $$
DECLARE
    v_def text := pg_get_functiondef('public.tjm_revisar'::regproc);
    v_nueva text;
BEGIN
    v_nueva := regexp_replace(v_def, '\s*-- P2 · Beds24 \(0081\).*?END IF;', '', '');
    IF v_nueva = v_def THEN
        RAISE NOTICE 'tjm_revisar ya no tenía el bloque de Beds24';
    ELSIF v_nueva ILIKE '%beds24%' THEN
        RAISE EXCEPTION 'tjm_revisar sigue nombrando beds24 tras quitar el bloque: revisar a mano';
    ELSE
        EXECUTE v_nueva;
    END IF;
END $$;

-- 6) Los avisos abiertos de Beds24 se cierran (los cerraría la próxima pasada; se hace ya)
UPDATE public.tjm_revisiones SET resuelto_at = now()
 WHERE resuelto_at IS NULL AND clave LIKE 'beds24:%';

-- 7) La configuración queda marcada como retirada (histórico)
INSERT INTO public.beds24_config (clave, valor) VALUES
    ('retirada', jsonb_build_object('fecha', '2026-12-02', 'motivo', 'cuenta 182120 cancelada; se sigue con MisterPlan (decisión 34 descartada)'))
ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now();
