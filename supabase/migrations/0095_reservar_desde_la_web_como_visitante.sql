-- 0095 · Un visitante vuelve a poder apartar fechas en /reservar.
-- La función corría con los permisos de quien llama y el visitante no puede leer `guest_bookings`,
-- así que `INSERT … RETURNING` fallaba siempre. Ahora corre con los suyos y comprueba dentro lo que
-- antes comprobaba la política de la tabla. El precio lo pone siempre check_availability.
CREATE OR REPLACE FUNCTION public.create_booking_hold(
    p_apartment_id bigint, p_check_in date, p_check_out date, p_pax integer,
    p_guest_name text, p_guest_email text, p_guest_phone text DEFAULT NULL::text)
RETURNS TABLE(booking_id bigint, booking_code text, total_price numeric, expires_at timestamp with time zone)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public', 'extensions', 'pg_temp'
AS $function$
DECLARE
    v_total numeric;
    v_breakdown jsonb;
    v_code text;
    v_expires timestamptz := now() + interval '15 minutes';
    v_id bigint;
    v_name  text := btrim(COALESCE(p_guest_name, ''));
    v_email text := lower(btrim(COALESCE(p_guest_email, '')));
    v_phone text := NULLIF(btrim(COALESCE(p_guest_phone, '')), '');
BEGIN
    IF length(v_name) NOT BETWEEN 2 AND 150
       OR length(v_email) > 200 OR v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
       OR length(COALESCE(v_phone, '')) > 30
       OR p_pax IS NULL OR p_pax NOT BETWEEN 1 AND 10 THEN
        RAISE EXCEPTION 'invalid_guest_data' USING ERRCODE = '22023';
    END IF;
    IF p_check_out - p_check_in > 30 THEN
        RAISE EXCEPTION 'stay_too_long' USING ERRCODE = '22023';
    END IF;
    -- A hold closes the dates for everybody: nobody keeps more than three at a time.
    IF (SELECT count(*) FROM public.guest_bookings gb
         WHERE gb.status = 'hold' AND gb.expires_at > now() AND lower(gb.guest_email) = v_email) >= 3 THEN
        RAISE EXCEPTION 'too_many_holds' USING ERRCODE = '22023';
    END IF;

    SELECT ca.total_price, ca.price_breakdown INTO v_total, v_breakdown
    FROM public.check_availability(p_check_in, p_check_out, p_pax) ca
    WHERE ca.apartment_id = p_apartment_id
    LIMIT 1;

    IF v_total IS NULL THEN
        RAISE EXCEPTION 'apartment_not_available' USING ERRCODE = '22023';
    END IF;

    LOOP
        v_code := public.generate_booking_code();
        EXIT WHEN NOT EXISTS (SELECT 1 FROM public.guest_bookings gb WHERE gb.booking_code = v_code);
    END LOOP;

    INSERT INTO public.guest_bookings (
        apartment_id, guest_name, guest_email, guest_phone,
        pax_count, check_in, check_out, total_price, price_breakdown,
        status, expires_at, booking_code, source
    ) VALUES (
        p_apartment_id, v_name, v_email, v_phone,
        p_pax, p_check_in, p_check_out, v_total, v_breakdown,
        'hold', v_expires, v_code, 'web'
    )
    RETURNING id INTO v_id;

    RETURN QUERY SELECT v_id, v_code, v_total, v_expires;
END $function$;
