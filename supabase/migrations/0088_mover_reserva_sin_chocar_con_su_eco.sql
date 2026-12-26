-- 0088 · Cambiar las fechas de una reserva no choca con su propio cierre (26-dic-2026)
-- Lo que TJM cierra en los canales vuelve por el calendario de Airbnb como «cerrado» sobre las mismas
-- noches. move_booking lo tomaba por ocupado y no dejaba alargar ni recortar la estancia.
DO $mig$
DECLARE v_def text; v_old text; v_new text;
BEGIN
    SELECT pg_get_functiondef('public.move_booking(bigint,bigint,date,date)'::regprocedure) INTO v_def;
    v_old := $a$        SELECT 1 FROM public.blocked_dates bd
        WHERE bd.apartment_id = p_apartment_id
          AND daterange(bd.start_date, bd.end_date + 1, '[)') && daterange(p_check_in, p_check_out, '[)')
$a$;
    v_new := $b$        -- Its own nights do not count: the closure we sent to the channels comes back through their
        -- calendar and would make a booking collide with itself.
        SELECT 1 FROM public.blocked_dates bd
        CROSS JOIN LATERAL generate_series(GREATEST(bd.start_date, p_check_in)::timestamp,
                                           LEAST(bd.end_date, p_check_out - 1)::timestamp, interval '1 day') g
        WHERE bd.apartment_id = p_apartment_id
          AND bd.start_date < p_check_out AND bd.end_date >= p_check_in
          AND NOT (v_bk.apartment_id = p_apartment_id AND v_bk.status IN ('hold', 'pending', 'confirmed')
                   AND g::date >= v_bk.check_in AND g::date < v_bk.check_out)
$b$;
    v_def := replace(v_def, E'\r\n', E'\n');
    IF position('collide with itself' IN v_def) > 0 THEN RETURN; END IF;
    IF position(v_old IN v_def) = 0 THEN RAISE EXCEPTION 'move_booking no es la esperada'; END IF;
    EXECUTE replace(v_def, v_old, v_new);
END $mig$;
