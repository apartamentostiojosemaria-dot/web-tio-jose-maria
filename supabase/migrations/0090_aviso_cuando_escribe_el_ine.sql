-- 0090 · When the INE writes, the phone rings (26-dic-2026)
-- The occupancy survey is a sample: it only has to be answered when the INE asks. The monthly task from 0007 was wrong
-- twice (rural survey instead of tourist apartments, and nobody had asked since 9-ene-2025). misterplan-correo now also
-- reads mail from ine.es and logs it with kind = 'ine'; this trigger turns that row into a push and one open task.

CREATE OR REPLACE FUNCTION public.tjm_avisar_ine()
 RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_titulo  text := 'Contestar la encuesta del INE (apartamentos turísticos)';
    v_periodo text := NULLIF(btrim(COALESCE(NEW.detail->>'periodo', '')), '');
    v_plazo   text := NULLIF(btrim(COALESCE(NEW.detail->>'plazo', '')), '');
    v_recl    boolean := COALESCE((NEW.detail->>'reclamacion')::boolean, false);
    v_linea   text;
BEGIN
    v_linea := to_char(COALESCE(NEW.received_at, now()) AT TIME ZONE 'Europe/Madrid', 'DD/MM/YYYY') ||
        CASE WHEN v_recl THEN ' · El INE la reclama' ELSE ' · El INE ha escrito' END ||
        COALESCE(' · Periodo: ' || v_periodo, '') || COALESCE(' · Plazo: ' || v_plazo, '') ||
        '. Está en el correo de los apartamentos; el cuestionario se rellena con las claves que trae.';

    UPDATE public.internal_tasks
       SET description = left(v_linea || chr(10) || COALESCE(description, ''), 4000), updated_at = now()
     WHERE title = v_titulo AND status = 'pending';
    IF NOT FOUND THEN
        INSERT INTO public.internal_tasks (title, description, category, priority, status, scheduled_date, recurrence, auto_reschedule, assigned_to)
        VALUES (v_titulo, v_linea, 'legal', 'high', 'pending', (now() AT TIME ZONE 'Europe/Madrid')::date + 3, 'none', false, 'jesus');
    END IF;

    PERFORM public.tjm_notificar_push(
        CASE WHEN v_recl THEN 'Jesús: el INE reclama la encuesta' ELSE 'Jesús: ha escrito el INE' END,
        COALESCE('Piden los datos de la ' || lower(v_periodo) || '. ', '') || 'Suelen dar cinco días. Está en el correo de los apartamentos.');
    RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION public.tjm_avisar_ine() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tjm_avisar_ine_trg ON public.mail_import_log;
CREATE TRIGGER tjm_avisar_ine_trg AFTER INSERT ON public.mail_import_log
    FOR EACH ROW WHEN (NEW.kind = 'ine') EXECUTE FUNCTION public.tjm_avisar_ine();
