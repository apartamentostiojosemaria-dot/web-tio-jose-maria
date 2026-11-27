-- 0085 · Vigilar que tiojosemaria.com es nuestra web (27-nov-2026)
-- ====================================================================
-- El 21-nov Hostinger activó solo su CDN en el hosting viejo (cuenta de Pep) y reescribió el DNS:
-- seis días sirviendo el WordPress antiguo con el certificado caducado sin que nadie se enterase.
-- La función `vigilar-web` (cada hora) mira DNS, portada y certificado y lo anota aquí:
--   · algo mal y antes bien  → aviso al móvil + tarea del sistema en el panel,
--   · bien y antes mal       → aviso «vuelve a funcionar» + la tarea se cierra sola.
-- Mientras siga mal, la tarea sigue abierta y no se repite el aviso cada hora.

CREATE TABLE IF NOT EXISTS public.salud_web (
    id            bigserial PRIMARY KEY,
    comprobado_at timestamptz NOT NULL DEFAULT now(),
    ok            boolean NOT NULL,
    problemas     text[] NOT NULL DEFAULT '{}',
    detalle       jsonb NOT NULL DEFAULT '{}'::jsonb
);
COMMENT ON TABLE public.salud_web IS 'Una fila por comprobación de la web (cron tjm-vigilar-web). Se guardan las últimas 200.';
ALTER TABLE public.salud_web ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS salud_web_gestion ON public.salud_web;
CREATE POLICY salud_web_gestion ON public.salud_web FOR SELECT TO authenticated USING (public.tjm_puede_gestionar());
GRANT SELECT ON public.salud_web TO authenticated;
GRANT ALL ON public.salud_web TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.salud_web_id_seq TO service_role;

CREATE OR REPLACE FUNCTION public.tjm_anotar_salud_web(p_ok boolean, p_problemas text[], p_detalle jsonb)
 RETURNS void
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
    v_antes boolean;
    v_titulo constant text := 'La web tiojosemaria.com tiene un problema';
    v_texto text := array_to_string(COALESCE(p_problemas, '{}'), ' · ');
BEGIN
    SELECT ok INTO v_antes FROM public.salud_web ORDER BY comprobado_at DESC LIMIT 1;
    INSERT INTO public.salud_web (ok, problemas, detalle) VALUES (p_ok, COALESCE(p_problemas, '{}'), COALESCE(p_detalle, '{}'::jsonb));
    DELETE FROM public.salud_web WHERE id NOT IN (SELECT id FROM public.salud_web ORDER BY comprobado_at DESC LIMIT 200);

    IF NOT p_ok AND v_antes IS DISTINCT FROM false THEN
        PERFORM public.tjm_notificar_push(v_titulo, left(v_texto || '. Los huéspedes pueden no estar viendo la web buena.', 230), '/panel');
        PERFORM public.tjm_tarea_del_sistema(v_titulo,
            to_char(now() AT TIME ZONE 'Europe/Madrid', 'DD/MM HH24:MI') || ' · ' || left(v_texto, 400)
            || ' · Mirar el Historial de DNS de tiojosemaria.com en Hostinger (cuenta de Pep).');
    ELSIF p_ok AND v_antes IS FALSE THEN
        PERFORM public.tjm_notificar_push('La web vuelve a estar bien', 'tiojosemaria.com apunta a nuestro servidor y el certificado es válido.', '/panel');
        UPDATE public.internal_tasks SET status = 'done', last_completed_at = now(),
               completion_notes = 'Resuelto solo: la comprobación ha vuelto a salir bien.', updated_at = now()
         WHERE title = v_titulo AND status = 'pending';
    END IF;
END $$;
REVOKE ALL ON FUNCTION public.tjm_anotar_salud_web(boolean, text[], jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tjm_anotar_salud_web(boolean, text[], jsonb) TO service_role;

-- Who calls the function from the database (same idea as tjm_disparar_correo).
CREATE OR REPLACE FUNCTION public.tjm_disparar_vigilar_web()
 RETURNS bigint
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE v_llave text; v_id bigint;
BEGIN
    SELECT decrypted_secret INTO v_llave FROM vault.decrypted_secrets WHERE name = 'ses_cron_token' LIMIT 1;
    IF COALESCE(btrim(v_llave), '') = '' THEN RETURN NULL; END IF;
    SELECT net.http_post(
        url     := 'https://nmtukksbzbnuzqsksdmw.supabase.co/functions/v1/vigilar-web',
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_llave),
        body    := '{}'::jsonb,
        timeout_milliseconds := 60000
    ) INTO v_id;
    RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.tjm_disparar_vigilar_web() FROM public, anon, authenticated;

SELECT cron.unschedule('tjm-vigilar-web') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tjm-vigilar-web');
SELECT cron.schedule('tjm-vigilar-web', '17 * * * *', $cron$SELECT public.tjm_disparar_vigilar_web();$cron$);
