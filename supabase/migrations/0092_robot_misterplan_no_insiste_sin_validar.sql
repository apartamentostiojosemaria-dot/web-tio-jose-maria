-- 0092 · Con el dispositivo sin validar, el robot no insiste (27-dic-2026)
-- Cada intento manda un correo con un enlace nuevo: el 26-dic fueron más de cien y taparon los de la familia.
-- Tras un rechazo solo vuelve a probar si alguien ha validado un dispositivo después, si ha pasado un día,
-- o si una persona pide enlace nuevo (rechazo_at = null).
ALTER TABLE public.misterplan_robot ADD COLUMN IF NOT EXISTS rechazo_at timestamptz;

CREATE OR REPLACE FUNCTION public.tjm_mp_esperar_validacion()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT COALESCE((SELECT r.sesion = 'validar' AND r.rechazo_at > now() - interval '24 hours'
                            AND NOT EXISTS (SELECT 1 FROM public.mail_import_log m
                                             WHERE m.received_at > r.rechazo_at AND m.subject ILIKE '%navegador autenticado%'
                                               AND m.sender ILIKE '%@ruralgest.net%')
                       FROM public.misterplan_robot r WHERE r.id), false);
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_esperar_validacion() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tjm_mp_robot_rechazo()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF NEW.sesion = 'validar' THEN NEW.rechazo_at := now(); ELSE NEW.rechazo_at := NULL; END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_robot_rechazo() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS tjm_mp_robot_rechazo ON public.misterplan_robot;
-- Fires on every report (they always write sesion), not when the heartbeat alone changes.
CREATE TRIGGER tjm_mp_robot_rechazo BEFORE UPDATE OF sesion ON public.misterplan_robot
    FOR EACH ROW EXECUTE FUNCTION public.tjm_mp_robot_rechazo();

CREATE OR REPLACE FUNCTION public.tjm_mp_robot_tarea(p_token text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_activo boolean;
BEGIN
    IF NOT public.tjm_mp_token_ok(p_token) THEN RAISE EXCEPTION 'no_autorizado' USING ERRCODE = '42501'; END IF;
    PERFORM public.tjm_mp_repasar();
    UPDATE public.misterplan_robot SET latido_at = now() WHERE id RETURNING activo INTO v_activo;
    RETURN jsonb_build_object(
        'activo', v_activo,
        'esperar_validacion', public.tjm_mp_esperar_validacion(),
        'cerrar', COALESCE((SELECT jsonb_agg(jsonb_build_object('apto', a.slug, 'noche', n.noche, 'clave', n.clave) ORDER BY n.noche)
                              FROM public.misterplan_noches n JOIN public.apartments a ON a.id = n.apartment_id
                             WHERE n.estado = 'pendiente' AND n.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date), '[]'::jsonb),
        'abrir',  COALESCE((SELECT jsonb_agg(jsonb_build_object('apto', a.slug, 'noche', n.noche, 'id_bloqueo', n.id_bloqueo) ORDER BY n.noche)
                              FROM public.misterplan_noches n JOIN public.apartments a ON a.id = n.apartment_id
                             WHERE n.estado = 'por_abrir' AND n.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date), '[]'::jsonb),
        'releer', COALESCE((SELECT jsonb_agg(jsonb_build_object('apto', a.slug, 'noche', n.noche) ORDER BY n.noche)
                              FROM public.misterplan_noches n JOIN public.apartments a ON a.id = n.apartment_id
                             WHERE n.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date
                               AND (n.estado IN ('cerrada', 'ya_cerrada')
                                    OR (n.estado = 'abierta' AND n.desde > now() - interval '2 days'))), '[]'::jsonb));
END;
$$;
