-- 0093 · Preparación para cerrar las columnas internas al visitante (0094). Solo añade:
-- no quita ningún permiso, así que puede aplicarse antes de desplegar la web.
--
-- Lo interno de `apartments`, `guidebooks` y `blocked_dates` es solo del equipo. Darse de alta con un correo es libre, así que `authenticated` cuenta como público.

-- Full row for the panel. Empty for anyone who is not staff or the service key.
CREATE OR REPLACE FUNCTION public.tjm_apartamentos_gestion()
RETURNS SETOF public.apartments
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$ SELECT a.* FROM public.apartments a WHERE public.tjm_puede_gestionar() $$;
REVOKE ALL ON FUNCTION public.tjm_apartamentos_gestion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tjm_apartamentos_gestion() TO authenticated, service_role;
COMMENT ON FUNCTION public.tjm_apartamentos_gestion() IS
  'Apartamentos con sus columnas internas, solo para el equipo (tjm_puede_gestionar).';

-- Public calendar: which nights are taken, never why nor by whom.
CREATE OR REPLACE FUNCTION public.tjm_fechas_ocupadas(p_apartment_id bigint)
RETURNS TABLE(start_date date, end_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp'
AS $$ SELECT b.start_date, b.end_date FROM public.blocked_dates b WHERE b.apartment_id = p_apartment_id $$;
REVOKE ALL ON FUNCTION public.tjm_fechas_ocupadas(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tjm_fechas_ocupadas(bigint) TO anon, authenticated, service_role;
COMMENT ON FUNCTION public.tjm_fechas_ocupadas(bigint) IS
  'Noches cerradas de un apartamento para el calendario público: solo fechas, sin motivo ni origen. end_date inclusivo.';

-- check_availability runs as the caller: it must keep seeing the blocks once the table is closed.
-- Only that clause changes; anything unexpected aborts the migration.
DO $do$
DECLARE
    v_def text := pg_get_functiondef('public.check_availability(date, date, integer)'::regprocedure);
    v_new text;
BEGIN
    IF v_def LIKE '%tjm_fechas_ocupadas%' THEN RETURN; END IF;
    v_new := regexp_replace(v_def,
        'FROM public\.blocked_dates bd\s+WHERE bd\.apartment_id = a\.apt_id\s+AND ',
        E'FROM public.tjm_fechas_ocupadas(a.apt_id) bd\n        WHERE ');
    IF v_new = v_def OR v_new ~ 'FROM public\.blocked_dates' THEN
        RAISE EXCEPTION 'check_availability no tiene la forma esperada';
    END IF;
    EXECUTE v_new;
END $do$;

-- The view only needs to know which channels are set up; the links come from the staff function.
DO $do$
DECLARE
    v_def text := pg_get_viewdef('public.v_channel_sync_status'::regclass);
    v_new text;
BEGIN
    IF v_def LIKE '%tjm_apartamentos_gestion%' THEN RETURN; END IF;
    v_new := regexp_replace(v_def, 'FROM apartments\y', 'FROM public.tjm_apartamentos_gestion() apartments', 'g');
    IF v_new = v_def THEN RAISE EXCEPTION 'v_channel_sync_status no tiene la forma esperada'; END IF;
    EXECUTE 'CREATE OR REPLACE VIEW public.v_channel_sync_status WITH (security_invoker = true) AS ' || v_new;
END $do$;
