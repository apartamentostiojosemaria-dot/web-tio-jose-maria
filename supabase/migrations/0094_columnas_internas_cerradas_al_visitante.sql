-- 0094 · El visitante deja de leer lo interno. Se aplica DESPUÉS de desplegar la web que ya no
-- pide `select *` sobre `apartments` ni lee `blocked_dates` (si no, la portada se queda sin pisos).
-- Una columna nueva en `apartments` nace cerrada: si la web la necesita, se añade a este GRANT.

-- apartments: column by column, also for `authenticated` (anyone can sign up with an email).
-- The panel reads the full row through tjm_apartamentos_gestion(). Writing does not change.
REVOKE SELECT ON public.apartments FROM anon, authenticated;
GRANT SELECT (id, name, slug, description, short_description, highlight, capacity_people, bed_config,
              bathrooms, num_habitaciones, tiene_internet, images, features, amenities, is_active,
              price_low, price_high, registration_number, updated_at)
    ON public.apartments TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.apartments FROM anon;

-- blocked_dates: staff only. The public calendar uses tjm_fechas_ocupadas().
DROP POLICY IF EXISTS "Fechas bloqueadas públicas" ON public.blocked_dates;
REVOKE ALL ON public.blocked_dates FROM anon;

-- guidebooks: the guest reads it with the booking code (tjm_ficha_huesped).
DROP POLICY IF EXISTS public_guidebooks_read ON public.guidebooks;
REVOKE ALL ON public.guidebooks FROM anon;

REVOKE ALL ON public.v_channel_sync_status FROM anon;

-- apartment_instructions: the team, or a guest with a booking under their own email.
DROP POLICY IF EXISTS "Clientes autenticados leen instrucciones" ON public.apartment_instructions;
DROP POLICY IF EXISTS "Huesped con reserva lee instrucciones" ON public.apartment_instructions;
CREATE POLICY "Huesped con reserva lee instrucciones" ON public.apartment_instructions
    FOR SELECT TO authenticated USING (
        public.is_staff() OR EXISTS (
            SELECT 1 FROM public.guest_bookings gb
            WHERE gb.guest_email = (auth.jwt() ->> 'email') AND gb.status IN ('confirmed', 'completed')
        )
    );
REVOKE ALL ON public.apartment_instructions FROM anon;
