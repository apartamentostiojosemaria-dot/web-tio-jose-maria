-- 0096 · Mientras alguien termina su reserva (15 min), la búsqueda deja de ofrecer ese apartamento.
-- check_availability corría con los permisos del visitante, que no lee `guest_bookings`, así que las
-- retenciones no contaban. Devuelve lo mismo que antes: solo datos públicos y precios.
ALTER FUNCTION public.check_availability(date, date, integer) SECURITY DEFINER;
