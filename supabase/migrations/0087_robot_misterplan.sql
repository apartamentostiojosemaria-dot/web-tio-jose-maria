-- 0087 · Robot TJM → MisterPlan (26-dic-2026)
-- ====================================================================
-- Lo que se apunta o se cierra en TJM (panel, web, Holidu) se traslada a MisterPlan como BLOQUEO por
-- noche, para que MisterPlan cierre Booking y Airbnb. Sin datos del huésped: solo el código TJM.
--
-- Modelo: estado deseado contra estado real, no una cola de eventos. Una noche perdida se recupera
-- sola en la siguiente pasada, y no hace falta ningún disparador en guest_bookings.
-- El robot vive en srv923085 y entra con un token propio que SOLO vale para estas dos funciones.

CREATE TABLE IF NOT EXISTS public.misterplan_noches (
    apartment_id  bigint NOT NULL REFERENCES public.apartments(id) ON DELETE CASCADE,
    noche         date   NOT NULL,
    clave         text   NOT NULL,
    estado        text   NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente', 'cerrada', 'ya_cerrada', 'por_abrir', 'abierta')),
    id_bloqueo    text,
    desde         timestamptz NOT NULL DEFAULT now(),   -- when the current state began
    detalle       text,
    avisado_at    timestamptz,
    PRIMARY KEY (apartment_id, noche)
);
CREATE TABLE IF NOT EXISTS public.misterplan_robot (
    id               boolean PRIMARY KEY DEFAULT true CHECK (id),
    activo           boolean NOT NULL DEFAULT false,
    token_sha256     text,
    latido_at        timestamptz,
    sesion           text,                              -- ok | sin_sesion | validar | error
    ultimo_error     text,
    ultima_lectura_at timestamptz,
    validado_at      date,                              -- device validation, expires after 3 months
    avisado_at       timestamptz
);
INSERT INTO public.misterplan_robot (id) VALUES (true) ON CONFLICT DO NOTHING;

ALTER TABLE public.misterplan_noches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.misterplan_robot  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.misterplan_noches, public.misterplan_robot FROM PUBLIC, anon, authenticated;

-- Nights that must be closed in MisterPlan because TJM says so.
-- What comes FROM MisterPlan (its mail) or through its channels (airbnb, escapada) is left out: no loops.
CREATE OR REPLACE FUNCTION public.tjm_mp_deseadas()
RETURNS TABLE (apartment_id bigint, noche date, clave text, canal text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT DISTINCT ON (x.apartment_id, x.noche) x.apartment_id, x.noche, x.clave, x.canal
      FROM (
        SELECT b.apartment_id, g::date AS noche, b.booking_code AS clave, b.channel AS canal, 1 AS orden
          FROM public.guest_bookings b
          CROSS JOIN LATERAL generate_series(b.check_in::timestamp, (b.check_out - 1)::timestamp, interval '1 day') g
         WHERE b.status IN ('pending', 'confirmed')
           AND b.check_out > (now() AT TIME ZONE 'Europe/Madrid')::date
           AND COALESCE(b.source, '') NOT IN ('misterplan', 'misterplan-correo', 'booking-extranet', 'test')
           AND b.booking_code IS NOT NULL
        UNION ALL
        SELECT d.apartment_id, g::date, 'TJM-' || upper(left(replace(d.id::text, '-', ''), 6)), d.source, 2
          FROM public.blocked_dates d
          CROSS JOIN LATERAL generate_series(d.start_date::timestamp, d.end_date::timestamp, interval '1 day') g
         WHERE d.end_date >= (now() AT TIME ZONE 'Europe/Madrid')::date
           AND (d.source IN ('manual', 'cierre')
                OR (d.source = 'holidu' AND COALESCE(d.external_kind, 'reserved') = 'reserved'))
      ) x
     WHERE x.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date
     ORDER BY x.apartment_id, x.noche, x.orden, x.clave;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_deseadas() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tjm_mp_repasar()
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
    INSERT INTO public.misterplan_noches AS n (apartment_id, noche, clave)
    SELECT d.apartment_id, d.noche, d.clave FROM public.tjm_mp_deseadas() d
    ON CONFLICT (apartment_id, noche) DO UPDATE
       SET clave      = EXCLUDED.clave,
           estado     = CASE n.estado WHEN 'por_abrir' THEN 'cerrada' WHEN 'abierta' THEN 'pendiente' ELSE n.estado END,
           desde      = CASE WHEN n.estado IN ('por_abrir', 'abierta') THEN now() ELSE n.desde END,
           avisado_at = CASE WHEN n.estado IN ('por_abrir', 'abierta') THEN NULL ELSE n.avisado_at END
     WHERE n.clave <> EXCLUDED.clave OR n.estado IN ('por_abrir', 'abierta');

    -- No longer wanted: open only what the robot itself closed.
    UPDATE public.misterplan_noches n
       SET estado = CASE WHEN n.estado = 'cerrada' AND n.id_bloqueo IS NOT NULL THEN 'por_abrir' ELSE 'abierta' END,
           desde = now(), avisado_at = NULL
     WHERE n.estado IN ('pendiente', 'cerrada', 'ya_cerrada')
       AND n.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date
       AND NOT EXISTS (SELECT 1 FROM public.tjm_mp_deseadas() d
                        WHERE d.apartment_id = n.apartment_id AND d.noche = n.noche);

    DELETE FROM public.misterplan_noches WHERE noche < (now() AT TIME ZONE 'Europe/Madrid')::date - 30;
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_repasar() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tjm_mp_token_ok(p_token text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions, pg_temp
AS $$
    SELECT EXISTS (SELECT 1 FROM public.misterplan_robot
                    WHERE token_sha256 IS NOT NULL AND length(COALESCE(p_token, '')) >= 40
                      AND token_sha256 = encode(extensions.digest(p_token, 'sha256'), 'hex'));
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_token_ok(text) FROM PUBLIC, anon, authenticated;

-- Robot asks: what do I have to do? (every few seconds; it opens MisterPlan only if there is something)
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

-- Robot reports what it SAW in the planning after acting (never what it «believes» it did).
-- p_noches: [{apto, noche, ve: 'propio'|'bloqueo'|'reserva'|'libre', id_bloqueo?}]
CREATE OR REPLACE FUNCTION public.tjm_mp_robot_parte(p_token text, p_sesion text, p_error text, p_noches jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_n int := 0;
BEGIN
    IF NOT public.tjm_mp_token_ok(p_token) THEN RAISE EXCEPTION 'no_autorizado' USING ERRCODE = '42501'; END IF;
    UPDATE public.misterplan_robot
       SET latido_at = now(), sesion = left(p_sesion, 20), ultimo_error = left(p_error, 300),
           ultima_lectura_at = CASE WHEN jsonb_array_length(COALESCE(p_noches, '[]'::jsonb)) > 0 THEN now() ELSE ultima_lectura_at END
     WHERE id;

    WITH v AS (
        SELECT a.id AS apartment_id, (e->>'noche')::date AS noche, e->>'ve' AS ve, e->>'id_bloqueo' AS id_bloqueo
          FROM jsonb_array_elements(COALESCE(p_noches, '[]'::jsonb)) e JOIN public.apartments a ON a.slug = e->>'apto'
         WHERE e->>'ve' IN ('propio', 'bloqueo', 'reserva', 'libre')
    ), n2 AS (
        SELECT n.apartment_id, n.noche, v.ve, CASE WHEN v.ve = 'propio' THEN v.id_bloqueo END AS id_bloqueo,
               CASE WHEN n.estado IN ('pendiente', 'cerrada', 'ya_cerrada') THEN
                        CASE v.ve WHEN 'propio' THEN 'cerrada' WHEN 'libre' THEN 'pendiente' ELSE 'ya_cerrada' END
                    ELSE CASE v.ve WHEN 'propio' THEN 'por_abrir' ELSE 'abierta' END
               END AS nuevo
          FROM public.misterplan_noches n JOIN v USING (apartment_id, noche)
    )
    UPDATE public.misterplan_noches n
       SET estado = n2.nuevo, id_bloqueo = n2.id_bloqueo, detalle = n2.ve,
           desde = CASE WHEN n.estado <> n2.nuevo THEN now() ELSE n.desde END,
           avisado_at = CASE WHEN n.estado <> n2.nuevo THEN NULL ELSE n.avisado_at END
      FROM n2 WHERE n.apartment_id = n2.apartment_id AND n.noche = n2.noche
       AND (n.estado <> n2.nuevo OR n.id_bloqueo IS DISTINCT FROM n2.id_bloqueo OR n.detalle IS DISTINCT FROM n2.ve);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    RETURN jsonb_build_object('cambiadas', v_n);
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_robot_tarea(text) FROM PUBLIC, authenticated;
REVOKE ALL ON FUNCTION public.tjm_mp_robot_parte(text, text, text, jsonb) FROM PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.tjm_mp_robot_tarea(text) TO anon;
GRANT EXECUTE ON FUNCTION public.tjm_mp_robot_parte(text, text, text, jsonb) TO anon;

-- What the family panel shows. Without p_reserva: is the robot in charge? With it: how is that booking.
CREATE OR REPLACE FUNCTION public.tjm_mp_estado(p_reserva bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_vivo boolean; v_total int; v_ok int;
BEGIN
    IF NOT public.is_staff() THEN RAISE EXCEPTION 'no_autorizado' USING ERRCODE = '42501'; END IF;
    SELECT activo AND sesion = 'ok' AND latido_at > now() - interval '10 minutes' INTO v_vivo FROM public.misterplan_robot;
    IF p_reserva IS NOT NULL THEN
        SELECT count(*), count(*) FILTER (WHERE n.estado IN ('cerrada', 'ya_cerrada')) INTO v_total, v_ok
          FROM public.guest_bookings b
          JOIN public.tjm_mp_deseadas() d ON d.clave = b.booking_code
          LEFT JOIN public.misterplan_noches n ON n.apartment_id = d.apartment_id AND n.noche = d.noche
         WHERE b.id = p_reserva;
    END IF;
    RETURN jsonb_build_object('robot', COALESCE(v_vivo, false), 'noches', v_total, 'cerradas', v_ok);
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_estado(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tjm_mp_estado(bigint) TO authenticated;

-- Watchman (every 5 min). Each problem is told ONCE to the phones, in plain words and with what to do.
CREATE OR REPLACE FUNCTION public.tjm_mp_vigilar()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE r public.misterplan_robot; x record; v_avisos int := 0;
BEGIN
    SELECT * INTO r FROM public.misterplan_robot;
    IF NOT COALESCE(r.activo, false) THEN RETURN jsonb_build_object('activo', false); END IF;
    PERFORM public.tjm_mp_repasar();

    FOR x IN
        SELECT n.clave, a.id AS apto_id, a.name AS apto, n.estado, min(n.noche) AS d1, max(n.noche) + 1 AS d2
          FROM public.misterplan_noches n JOIN public.apartments a ON a.id = n.apartment_id
         WHERE n.avisado_at IS NULL AND n.noche >= (now() AT TIME ZONE 'Europe/Madrid')::date
           AND ((n.estado IN ('pendiente', 'por_abrir') AND n.desde < now() - interval '10 minutes')
                OR (n.estado = 'ya_cerrada' AND n.detalle = 'reserva'
                    AND EXISTS (SELECT 1 FROM public.guest_bookings b WHERE b.booking_code = n.clave
                                   AND b.channel IN ('web', 'telefono', 'whatsapp', 'holidu', 'otro'))))
         GROUP BY 1, 2, 3, 4
    LOOP
        IF x.estado = 'pendiente' THEN
            PERFORM public.tjm_notificar_push('Cierra ' || x.apto || ' en MisterPlan',
                'No ha salido solo. Bloquea a mano del ' || to_char(x.d1, 'DD/MM/YYYY') || ' al ' || to_char(x.d2, 'DD/MM/YYYY') || ' (' || x.clave || ').');
        ELSIF x.estado = 'por_abrir' THEN
            PERFORM public.tjm_notificar_push('Abre ' || x.apto || ' en MisterPlan',
                'No ha salido solo. Quita el bloqueo ' || x.clave || ', del ' || to_char(x.d1, 'DD/MM/YYYY') || ' al ' || to_char(x.d2, 'DD/MM/YYYY') || '.');
        ELSE
            PERFORM public.tjm_notificar_push('Mira ' || x.apto || ' en MisterPlan',
                'Del ' || to_char(x.d1, 'DD/MM/YYYY') || ' al ' || to_char(x.d2, 'DD/MM/YYYY') || ' ya hay una reserva allí. Si es la misma, no hagas nada; si es otra, hay dos para las mismas noches (' || x.clave || ').');
        END IF;
        UPDATE public.misterplan_noches SET avisado_at = now()
         WHERE apartment_id = x.apto_id AND clave = x.clave AND estado = x.estado;
        v_avisos := v_avisos + 1;
    END LOOP;

    -- Robot silent, logged out, or its device about to expire: at most one message a day.
    IF COALESCE(r.avisado_at, 'epoch') < now() - interval '24 hours' THEN
        IF COALESCE(r.latido_at, 'epoch') < now() - interval '15 minutes' OR COALESCE(r.sesion, 'error') <> 'ok' THEN
            PERFORM public.tjm_notificar_push('MisterPlan no se cierra solo ahora mismo',
                'Hasta nuevo aviso, apunta también en MisterPlan. Jesús tiene que mirarlo' ||
                CASE r.sesion WHEN 'validar' THEN ': falta validar el robot en el correo de MisterPlan.'
                              WHEN 'sin_sesion' THEN ': MisterPlan no le deja entrar.' ELSE '.' END);
            UPDATE public.misterplan_robot SET avisado_at = now() WHERE id; v_avisos := v_avisos + 1;
        ELSIF r.validado_at IS NOT NULL AND r.validado_at + 83 <= (now() AT TIME ZONE 'Europe/Madrid')::date THEN
            PERFORM public.tjm_notificar_push('Jesús: toca validar el robot de MisterPlan',
                'El permiso caduca hacia el ' || to_char(r.validado_at + 90, 'DD/MM') || '. Si no, dejará de cerrar solo.');
            UPDATE public.misterplan_robot SET avisado_at = now() WHERE id; v_avisos := v_avisos + 1;
        END IF;
    END IF;
    RETURN jsonb_build_object('activo', true, 'avisos', v_avisos);
END;
$$;
REVOKE ALL ON FUNCTION public.tjm_mp_vigilar() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule('tjm-robot-misterplan', '*/5 * * * *', $CRON$ SELECT public.tjm_mp_vigilar(); $CRON$);
