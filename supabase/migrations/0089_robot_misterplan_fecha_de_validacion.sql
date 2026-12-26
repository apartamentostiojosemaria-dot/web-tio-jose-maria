-- 0089 · El robot apunta solo la fecha en que MisterPlan valida su navegador (26-dic-2026)
-- La validación caduca a los 3 meses; tjm_mp_vigilar avisa una semana antes con esta fecha.
CREATE OR REPLACE FUNCTION public.tjm_mp_robot_validado()
RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
    IF OLD.sesion = 'validar' AND NEW.sesion = 'ok' THEN
        NEW.validado_at := (now() AT TIME ZONE 'Europe/Madrid')::date;
        NEW.avisado_at := NULL;
    ELSIF OLD.sesion IS DISTINCT FROM NEW.sesion AND NEW.sesion = 'ok' THEN
        NEW.avisado_at := NULL;
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_robot_validado() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS tjm_mp_robot_validado ON public.misterplan_robot;
CREATE TRIGGER tjm_mp_robot_validado BEFORE UPDATE OF sesion ON public.misterplan_robot
    FOR EACH ROW EXECUTE FUNCTION public.tjm_mp_robot_validado();
