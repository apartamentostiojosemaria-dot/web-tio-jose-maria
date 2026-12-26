-- 0091 · The guest form never shows a placeholder address (26-dic-2026)
-- MisterPlan masks Booking guests' addresses, so those bookings carry «sin-email+c…@tiojosemaria.local». The pre-check-in
-- prefilled the field with it and the guest left it there (bookings 129 and 139): their real address was lost and the
-- police record carried a fake one. Same with Booking's relay (@guest.booking.com): the field must be empty and ask.
--   1. tjm_precheckin_reserva returns guest_email only when it is the guest's own.
--   2. tjm_normalizar_viajero drops our placeholders if any still arrives (a typo is left alone: only our two domains).

DO $do$
DECLARE d text; n text;
BEGIN
    d := pg_get_functiondef('public.tjm_precheckin_reserva(text)'::regprocedure);
    n := replace(d, 'CASE WHEN r.ventana = ''abierta'' THEN r.guest_email    END',
        'CASE WHEN r.ventana = ''abierta'' AND NOT public.tjm_es_relleno(r.guest_email) AND r.guest_email NOT ILIKE ''%@guest.booking.com'' THEN r.guest_email END');
    IF n = d THEN RAISE EXCEPTION 'tjm_precheckin_reserva has changed: review by hand'; END IF;
    EXECUTE n;

    d := pg_get_functiondef('public.tjm_normalizar_viajero()'::regprocedure);
    n := replace(d, 'NEW.email               := NULLIF(btrim(COALESCE(NEW.email, '''')), '''');',
        'NEW.email               := NULLIF(btrim(COALESCE(NEW.email, '''')), '''');
    IF NEW.email ILIKE ''%@tiojosemaria.local'' OR NEW.email ILIKE ''%@example.invalid'' THEN NEW.email := NULL; END IF;');
    IF n = d THEN RAISE EXCEPTION 'tjm_normalizar_viajero has changed: review by hand'; END IF;
    EXECUTE n;
END $do$;
