# Progreso — tio-jose-maria

> Estado vivo. **Se actualiza al cerrar cada sesión de código**, en el mismo commit. Tope: dos pantallas; lo viejo sale a
> `docs/historico/` o al log de git. Es la fuente del estado que se le enseña al cliente (en PDF, en llano).

## Etapa
- Talla: grande · Modo: professional
- Estado: OPERANDO (en producción desde may-2026; fase 1 de cimientos en curso)  <!-- IDEA · DEFINIDO · DISEÑADO · PREPARADO · CONSTRUIDO · VALIDADO · PUBLICADO · OPERANDO · MEJORANDO -->
- Negocio (contrato, fase, siguiente paso con el cliente): `estado.md` del cliente en el OS (`clients/tio-jose-maria`).

## Controles aprobados (una línea cada uno; no hay otro registro)
<!-- AAAA-MM-DD · Control NN (nombre) · aprobado por <persona y función> · prueba: <dónde está la evidencia> -->
- ninguno todavía

**2027-01-01** · rama `feat/elegir-dias-arrastrando`: en el panel los días se eligen arrastrando en un calendario (cierres, temporadas, precio especial, apuntar y cambiar reserva) y lo añadido en Precios se puede deshacer. Salen rayadas las noches con reserva, cerrar encima avisa antes, y una estancia se alarga o se acorta arrastrando su último día. Visto con datos inventados en ordenador y en tamaño de móvil (390 y 320); publicado con el OK de Jesús; falta probarlo en un teléfono de verdad.

## Última sesión (2027-01-01) · actualización de seguridad de las piezas
- Web: de 3 fallos críticos y 18 graves a 0 (quedan 5 medios); solo cambia `package-lock.json`. Tareas: de 10 graves a 0, con
  `trigger.dev` 4.9.10 y `nodemailer` 11. Probado antes en copia aparte: 21 direcciones iguales que las publicadas y 44 pruebas.
- Volver atrás: revertir este cambio en `main` (publica solo la web y las tareas).

## Sesión anterior (2026-12-27) · permisos de lectura por columnas
- `0093` y `0094` aplicadas: la clave pública lee solo las columnas que enseña la web; lo interno, solo el equipo con
  `tjm_apartamentos_gestion()`; el calendario público, con `tjm_fechas_ocupadas()`. Orden: `0093` → web publicada → `0094`.
- Visto en producción: portada, ficha, calendario, precheckin y guía con una reserva `test` (borrada), todo el panel y la vista completa.
- **Reservar en `/reservar` vuelve a funcionar** (`0095`): `create_booking_hold` corría con los permisos del visitante y
  `INSERT … RETURNING` chocaba con la RLS, así que fallaba siempre. Ahora es `SECURITY DEFINER` y comprueba dentro nombre, correo,
  personas (1-10), 30 noches y tres reservas a medias por correo. Con Stripe en modo prueba (`cs_test_…`) la página termina en WhatsApp
  con el mensaje escrito; con la clave real pasa a cobrar sola, sin tocar código. Orden: web publicada → `0095`.
  `0096`: la búsqueda ya no ofrece un apartamento retenido. Visto en producción como visitante, en tamaño de teléfono; prueba borrada.
- También de antes: `v_channel_sync_status` tarda 4 s (hasta 7,5; el límite son 8) porque `channel_sync_log_read` llama a `is_staff()`
  por fila; con `(select is_staff())`, 0,13 s. Y `/admin` abierto de golpe manda a `/panel` aunque haya sesión (`App.jsx`, no espera a `getSession`).

## Sesión anterior (2026-12-08) · Search Console: una URL por página y 404 sin canónica
- Encargo de Jesús (vía Muse, #agentes). En Search Console el sitemap está sano: 16 indexadas, 3 del blog pendientes de Google y 0 redirecciones.
- `nginx.conf`: las URLs con barra final pasan con 301 a la URL sin barra (salvo `/maqueta/` y `/assets/`), y los `…/feed/` y `/search/…` del WordPress viejo pasan con 301 a su página.
- 404: el cuerpo ya es `/404/index.html` (NotFound prerenderizado, `noindex, nofollow` y sin canónica), no la portada con «index, follow»; `/404` pedido a mano da 404. `PageHead` no pone canónica en las páginas con noindex. Fuera `public/404.html` (lo que quedaba de GitHub Pages).
- Probado con nginx:alpine en un contenedor de prueba: 19 casos (301, 404, `/maqueta/`, `/assets/`, `/admin/`) bien.

## Sesión anterior (2026-12-05) · el parte sale con los que han rellenado
- TJM-2F8410 (Lavanda): reservada para 4, entran 3 y rellenan 3; el parte llevaba desde la 1:00 parado («falta una ficha»)
  y el aviso pedía corregir el número en el panel, que no tiene dónde. Jesús: «que se ajuste al número de fichas rellenas».
- `submit-ses-hospedajes` (desplegada 5-dic): si ya han entrado (`checkin_at` o día de entrada pasado), el parte no está
  comunicado y hay menos fichas que `pax_count`, baja `pax_count` a las fichas y sigue. `trg_marcar_modificacion` (0063)
  apunta el cambio y `barrido-reservas` (:23) se lo comunica al Ministerio. Antes de entrar no se toca nada.
- Lavanda: puesta en 3 a mano y parte mandado el 5-dic 18:19 (`enviado_pendiente_acuse`).

## Sesión anterior (2026-12-03) · primeras pruebas automáticas de la web
- `npm test` ya existe: `node --test "src/**/*.test.js"` (sin dependencias nuevas). 22 pruebas en verde de `src/utils`
  (`seoMeta`, `fileValidation`, `imageTransform`, `supabaseImage`). Escritas por Amazon Ergo (prueba de ayudante de código,
  `scripts/ergo/encarga.sh` del OS) y revisadas por Claude.
- `truncateForMeta` ya no pasa de `max` contando la «…» y su umbral de corte es el 65 % de `max` (con 155 sigue en 100).
- Pendiente: pruebas de componentes; `fileValidation` falla en abierto si `file.size` no es número (solo UX, el servidor valida).

## Sesión anterior (2026-12-02) · Beds24 fuera; `misterplan-correo` sin perder pasadas
- **Beds24 retirado** (Jesús, 2-dic vía Remi: cuenta 182120 cancelada hoy con borrado total; se sigue con MisterPlan; **decisión 34
  descartada**). Migr. `0086`: fuera los crons `tjm-beds24-repaso` y `tjm-beds24-reintento`, los 4 disparadores de
  `guest_bookings`/`blocked_dates`, las 4 funciones `tjm_beds24_*`, la llave `beds24_cron_token` de Vault y el bloque Beds24 de
  `tjm_revisar`. `beds24-sync` v7 = stub que responde 410. Datos guardados: `beds24_bookings` (1), `beds24_sync_log` (4.173),
  `beds24_config` (+ clave `retirada`). Ya había empezado el ruido: repaso de 08:20 UTC con `token 401`. Comprobado tras aplicar:
  0 crons, 0 disparadores, 0 funciones con «beds24», `tjm_revisar()` corre sin nombrarlo. TJM → MisterPlan, sin tocar (se pregunta a MisterPlan).
- **`misterplan-correo` OOM (2-dic 01:00 UTC)**: el run murió con `TASK_PROCESS_OOM_KILLED` a los 438 s **sin llegar a empezar el
  intento** (traza sin «Attempt 1» ni `run()`; el de las 01:10 leyó 0 correos nuevos y la ventana tenía 6 cabeceras): no lo causó
  un lote ni un adjunto. Único fallo en 24 h (las otras 143 pasadas, 5-43 s). El daño real: Trigger.dev **no reintenta un OOM** y
  la pasada se perdía. Arreglo: la tarea reintenta una vez en `small-2x` si hay OOM (`retry.outOfMemory`, normal sigue en `small-1x`)
  y nunca descarga un correo de más de 2 MB (se registra para que lo mire alguien). Ver «Entorno» para el despliegue.

## Sesión anterior (2026-11-30) · direcciones antiguas que daban 404
- Revisando el informe de una agencia (YAG) y los avisos de Search Console del 29-nov: Google conserva páginas del sitio viejo
  («Rooms archivo», «Contacto - www.tiojosemaria.com», «Apartamento Tomillo») y la marca «apartamentos Tío José María» solo
  sacaba `/hinojares` en el 11.º puesto (DataForSEO, móvil, España). De 124 direcciones antiguas (lista de web.archive.org),
  **106 daban 404**. `nginx.conf` las manda con 301 a su página nueva (apartamento, rutas, guía, Hinojares, eventos, reservar,
  privacidad o portada); probado en un nginx aparte y en producción: 103 → 301, quedan 5 sin sentido (captchas, imágenes).
  `/guia-cazorla` existía en la app pero daba 404 (no se prerenderizaba ni estaba en el sitemap): añadida a los dos. Medir de nuevo la marca y
  el informe de indexación de Search Console en 2-3 semanas.

## Sesión anterior (2026-11-27) · la web servía el WordPress viejo
- **21→27-nov**: Hostinger activó solo su CDN en el hosting viejo (cuenta de Pep) y reescribió `@` y `www`: se servía el WordPress antiguo con el certificado caducado. DNS restaurado (`A @` y `A www` → 148.230.126.72, sin AAAA), dominio excluido del CDN automático. **Sitio viejo borrado el mismo 27-nov** (copia en el VPS `/root/copias/tjm/tiojosemaria-wordpress-viejo-2026-11-27.zip`), sin la casilla de borrar el correo: `informacion@tiojosemaria.com` (reenvía a la gmail) sigue como «Free Business Email» aparte (vence 2027-09-17) y mx1.hostinger.com lo acepta. La zona quedó solo con `A @`/`A www` → 148.230.126.72 y los registros de correo. Memoria del OS: `gotcha-tjm-hostinger-cdn-automatico-pisa-el-dns`.
- **Vigilante de la web** (migr. `0085`, función `vigilar-web` v1, cron `tjm-vigilar-web` cada hora a :17): DoH de Google y Cloudflare (`@`/`www` solo 148.230.126.72, sin IPv6), portada por https y que sea la nuestra, certificado (Cert Spotter) con más de 15 días. Mal → push + tarea del sistema; bien otra vez → push y tarea cerrada. Probado: comprobación real en verde (cert a 24 días), fallo provocado → push a 3 móviles + tarea; vuelta → push + tarea cerrada sola.

## Sesión anterior (2026-11-05) · Beds24 (retirado el 2-dic, migr. `0086`)
- **Tubería Beds24 montada y probada en la cuenta de prueba** (propiedad 366113, prueba hasta el 19-nov; migr. `0077`, función `beds24-sync` v1). TJM → Beds24: bloqueo creado/borrado → Beds24 cierra/abre en 0,6 s. Beds24 → TJM: cambio de fechas y cancelación de una reserva de prueba (95730807, ya cancelada) → espejo `beds24_bookings` en ~10 s por el aviso. Cron de repaso cada 10 min. Coste: 2,1 créditos por pasada (límite 100/5 min).
- **Ojo**: las reservas creadas o cambiadas por la API solo avisan con `actions.allowWebhooks = true`. Beds24 cierra sola toda fecha sin precio (hoy hay precios hasta el 31-dic-2027).
- **Batería completa** (`docs/anexos/2026-11-05-pruebas-beds24.md`): 22/22 TJM → Beds24, 16/16 Beds24 → TJM, cuadre 1.688 noches sin diferencias. Encontró y se arreglaron 6 fallos (migr. `0078` llave en Vault, `0079` cola + reintento cada minuto; token reutilizado; aviso por correo si falla).
- **Avisos al móvil (5-nov, Jesús: «llegan palabras en inglés y al pulsar no abre lo que marca»)**: migr. `0080` + `push-enviar` + `public/push-sw.js`. Cada aviso de una reserva abre SU ficha (y la hoja del parte o de la factura cuando toca); si cita un TJM-XXXXXX, también; textos en castellano llano (fuera Resend/verified/DKIM y motivos de rebote en inglés); cortes por palabras con «…». Probado en el iPhone de Jesús: abrió la reserva de Carmen Toro. El «from Tío José María» del iPhone lo añade iOS en inglés y no se puede quitar (Android no lo pone).
- **Vigilante de Beds24 (migr. `0081`)**: cada pasada completa lee Beds24 y lo compara noche a noche con TJM (`detalle.cuadre`); `tjm_revisar` abre revisiones `beds24:parado`, `beds24:descuadre`, `beds24:cola` (gerente, alta) y `beds24:sin_precio` (Jesús). Probado: una noche estropeada a propósito en Beds24 se detectó y el repaso la arregló; la revisión se cerró sola en 24 s.
- **Auditoría completa del 5-nov (datos, textos, procesos, panel)**: arreglado y publicado — notas de reservas en llano (todas las fuentes, 49 notas reescritas), textos del panel y correos (`c4f8c0e`: sin errores técnicos, «entrada», fechas con mes, euros exactos, opinión con la plantilla en 4 idiomas), vigilante que se caía con un parte sin enviar (`0082`), anglicismo en aviso (`0083`), panel y web (`d1b8cf0`: no muestra datos falsos si falla la red, «Atrás» cierra hojas y pasos, aviso antes de perder lo escrito, comprobación de precios, nombre y apellidos separados, 4 personas máx., barra de cookies). Datos: Airbnb TJM-99E7EC a «lo cobra Airbnb», reservas de prueba de abril marcadas, 3 comunicaciones al MIR de canceladas a «no procede», tarea de devolver 655 € (TJM-50B82F). **El panel con sesión no se ha probado en pantalla** (solo código + build + web pública en producción).
- **5-nov (tarde) · lo que se pudo resolver de la auditoría**: reserva de varios apartamentos (TJM-926D86 = Romero + Albahaca; el importador solo apuntaba uno) — el lector del bono ve todos y cierra los demás con un bloqueo ligado a la reserva (`f768efa`; Albahaca 5-7 dic cerrada a mano). Un solo camino de reserva: la ficha del apartamento lleva a `/reservar` con fechas y apartamento (antes mandaba una «solicitud» sin pago). Fuera «Limpiezas» del panel. Avisos de canal: uno por caída, recordatorio diario y «vuelve a funcionar» (CasasRurales Tomillo, caído en su lado, mandó 9 correos en 24 h). Blog: la escapada en pareja sin chimenea ni «casona», URL nueva y 301 (`0084`, `b8d3454`).
- **Falta para producción**: (1) promover el espejo a `guest_bookings` (canal, comisión, VCC, sin duplicar con `misterplan-correo`); (2) pagar Beds24 y conectar Booking/Airbnb (extranet: proveedor de conectividad); (3) apagar el lector de correos de MisterPlan; (4) precios y estancias mínimas de TJM → Beds24.

## Sesión anterior (2026-10-27)
- **Cuenta Stripe vista en el panel (28-oct)**: cuenta real `acct_1To4EoCgEreqdrCB` «Apartamentos Tio Jose Maria», correo `apartamentostiojosemaria@gmail.com`, **sin verificar**; activación empezada (tipo de empresa «Vendedor», España) y parada en «Datos personales». Pasos que quedan: datos personales (nombre, apellidos, fecha de nacimiento, domicilio, móvil, ¿ciudadano español?), datos de la empresa, productos o servicios, datos públicos, texto del cargo en el extracto, banco (IBAN), asegurar la cuenta (2FA), elementos adicionales y enviar. Las claves de la web (`sk_test`) son del entorno de prueba `acct_1To4F2CY8ixCuICR` (saldo de prueba 173,90 €).
- **Formulario cifrado de datos del titular** (`/datos/:token`, migr. `0076`, función `recibir-datos-titular` v1): para activar Stripe sin pasar DNI ni IBAN por WhatsApp. Se cifra en el navegador con la clave pública (`src/constants/datosTitularClave.js`); la privada solo en `.env.local` del OS. Probado con datos falsos: avisos de DNI/IBAN, nada en claro en la red, enlace de un uso, abusos rechazados, tabla cerrada a anónimos, lectura y borrado con el script. Campos según la lista oficial de Stripe para persona física en España (endpoint `get-requirements-for-setups`, 28-oct): nombre, apellidos, domicilio, fecha de nacimiento, móvil, correo, nacionalidad e IBAN; DNI opcional (solo si Stripe pide verificar con documento).
- **Stripe está en MODO PRUEBA** (28-oct, comprobado con una retención de prueba en nov-2027, ya borrada): `create-payment-session` devuelve `cs_test_…`. Ningún huésped puede pagar hoy en la web. Para activarlo: cuenta Stripe activada a nombre del titular (DNI, IBAN) → `sk_live` y `whsec` live con `pegar-clave.py` → webhook live → cobro real pequeño + devolución. Bloqueado por: datos del titular (Jesús con sus padres).
- «Casona» fuera de toda la web (28-oct, Jesús: «es más del norte»): ahora «casa» / «casa de pueblo» en código, `llms.txt`, JSON-LD y base (`web_config`, apartamentos, 2 artículos, historia del pueblo).
- **La casona es del siglo XVIII** (Jesús, 27-oct, confirmando lo que dijo su padre el 17-jul; el plan del 13-sep la había
  vuelto a XVII para cuadrar con los portales). Cambiado en `index.html` (JSON-LD), `public/llms.txt`, `HomePage.jsx`,
  `GuiaCazorla.jsx` y en la base (`web_config` footer/hero/intro, Albahaca, Lavanda y el artículo
  `donde-alojarse-sierra-de-cazorla-hinojares`). La iglesia de San Marcos sí es del XVII y no se toca. Pendiente fuera de la
  web: Booking, Airbnb y la ficha de Google siguen diciendo XVII.
- **Portada de prueba `/prueba/portada`** (noindex, sin enlaces): rehecha el 23-dic con las piezas de Dinamo Sites que eligió
  Jesús («Móntala en prueba»); la portada publicada no se toca. Panorámica real de Hinojares (Commons, CC0) bajo el título y el
  buscador, y otra vez al pie; `src/components/prueba/`: `LibroDeRutas` (una ruta a la vez, tiempo de mañana de open-meteo),
  `CalendarioSierra` (berrea, aceituna, San Antón, San Marcos, agosto) y `RamaOlivo` (dibujo por código). Fondo claro en toda la
  página; con `prefers-reduced-motion` no se anima nada. El buscador va a `/reservar?entrada=&salida=&personas=`. Fotos de rutas
  enlazadas a Wikimedia con su autor: **copiarlas a nuestro servidor antes de pasarla a portada real**. Falta: foto de Mari
  Carmen y Jesús (va la puerta de la casa) y OK de Jesús para sustituir la portada.
- `docs/GOOGLE_BUSINESS_PROFILE.md` sin chimenea (atributo, descripción y fotos), por la regla del 18-sep.

## Sesión anterior (2026-10-26)
- Correos a direcciones tapadas: MisterPlan tapa algunas («n***@***.com») y el lector las guardaba tal cual; el de los 7 días
  de TJM-513DC3 (entra el 31-oct) falló el 24 y el 25-oct (Resend 422). Lector (`tjm-jobs`) las descarta y avisa; migr.
  `0072` aplicada (6 fichas y 6 reservas → relleno); `send-booking-email` v22 se salta lo no válido (`invalid_email`),
  probado con una reserva de prueba ya borrada. Las 3 reservas futuras (513DC3, 1682E4, 387400) no tienen correo real:
  tienen teléfono.
- `search_path` fijo: migr. `0073` aplicada; las 20 funciones de `public` que lo tenían mutable (4 `SECURITY DEFINER`) buscan
  ya en `public, extensions, pg_temp`. Probado antes en la base con vuelta atrás (mismos resultados y disparadores de
  reservas, clientes y precios bien); linter `function_search_path_mutable` a 0. T-10 del gerente cerrada (el obrero
  había fallado dos veces: c60c24, d1ec8b).
- Resto de avisos de seguridad (migr. `0074`, `0075`): fuera el permiso público de 2 funciones de disparador, de
  `tjm_ficha_reserva_viva` y de `tjm_checkin_verificar` para quien no ha entrado; `vector` y `btree_gist` a `extensions`;
  política explícita «solo el servidor» en 5 tablas. Probado: web 200, lecturas públicas 200, ficha y factura del huésped
  responden, reservas solapadas siguen rechazadas. Avisos del linter: de 93 a 60 (17 + 41 de funciones de huésped y de panel, a propósito; `pg_net`; contraseñas filtradas, de Jesús).

## Sesión anterior (2026-10-24)
- Limpieza fuera del sistema (Jesús: «lo lleva bien, no hace falta que avise»; se acumulaban 10 sin marcar del 11-sep al
  20-oct): migr. `0069` aplicada; la reserva confirmada ya no crea limpieza, `tjm_revisar()` ya no avisa y las 10 se cerraron
  con nota. Comprobado en la base: 0 pendientes, 0 avisos de limpieza, `tjm_revisar()` corre (4 abiertos, todos de Jesús).
- Copia de la base (migr. `0070`-`0071`, usuario `tjm_copia` de solo lectura): dentro de la copia nocturna cifrada del VPS,
  restaurada con 0 errores; simulacro mensual. Token de Supabase `claude-code-tjm`: caduca el 16-dic, aviso el 2-dic.
- SEO de marca: la portada cayó del top 20 del 12 al 19-oct («apartamentos tio jose maria hinojares») y hoy vuelve al 2.º
  orgánico. Datos estructurados: un solo `@id`, 7 perfiles en `sameAs` comprobados, sin chimenea. El vigía cuenta ya el
  orden orgánico (antes, la posición absoluta).
- Mantenimiento (`internal_tasks`, plantilla del 22-jun): retiradas caldera (no hay; radiadores eléctricos), piscina y tasa
  anual del registro (no existe); extintores esperan las fechas reales de Jesús.

## Sesión de antes (2026-10-16)
- Hecho: kit de repo instalado; PRD con objetivos O1-O6; fase 1 entera (1.1-1.6): parte cada hora, dato que falta se consigue,
  reglas M1-M7, F1, F4, cambios de reserva al Ministerio (F5), estancias y limpiezas que se cierran solas, tareas con responsable
  y «Tareas de la casa» en el panel, `tjm_revisiones` + vigilante de tareas programadas (migr. 0061-0063 aplicadas; función
  `submit-ses-hospedajes`, `request-review` y `send-booking-reminders` desplegadas).
- Seguridad (revisión del 16-oct, migr. 0068): el enlace de baja de los correos **no identificaba a nadie** (leía
  `customers` sin sesión y RLS no lo deja) → ahora `tjm_baja_leer` / `tjm_baja_confirmar` por token; probado en local
  con token real (muestra la cuenta) y falso (error), y la baja en la base con rollback. `record_marketing_consent` ya no
  deja dar de baja ni firmar como `admin_panel` sin ser admin. `portal_events`, `client_notifications_read` y
  `materials_library` (restos de otro proyecto) ya no se pueden escribir sin ser admin (antes, `portal_events` lo borraba cualquiera).
- 18-oct: `misterplan-correo` (Trigger.dev) se pasó de 120 s el 15 y el 18-oct **con** los límites del 9-oct puestos (la
  versión `20261009.1` es el commit 9c24d6b): eran por operación, no por pasada. Ahora busca en el servidor solo el correo de
  RuralGest/MisterPlan (41 = los 41 del registro desde el 11-sep) y un reloj corta la pasada a los 95 s sin error (la siguiente
  recoge el resto). Pasada en seco: 9 s; corte forzado a 1,5 s: termina limpia. Ningún correo se perdió en esos fallos.

## En curso
- 28-oct: maqueta 3D del pueblo y la casa en **`/maqueta/`**, página oculta (noindex, fuera del menú y del sitemap) para que
  Jesús la comparta con un enlace. Se genera fuera del repo (`clients/tio-jose-maria/projects/web-portada/casa-3d`,
  `scripts/publicar_web.py` → `public/maqueta/`); three.js va servido desde la web porque la CSP solo admite scripts propios.
  El service worker no la precachea ni la contesta con la SPA (`vite.config.js`); nginx manda `/maqueta` a `/maqueta/`.
- Fase 2 hecha el 16-oct: `tjm_parte_gerente()` (0064) + función `parte-gerente` (llave GERENTE_TOKEN; GET = parte del
  negocio con revisiones frescas, POST = aviso a la familia, máx. 3/día). El gerente corre en la oficina de Hermes (VPS)
  laborables 07:10 y 15:10 y fines de semana 07:10, **en sombra** hasta ~23-oct. Plazos de pg_net corregidos (0066, 0067).

## Bloqueado (qué y por quién)
- TJM-8A9D74 (Booking, entra 30-oct): sin teléfono ni correo real del titular → fuera de plazo con el Ministerio. Lo consigue
  la familia en la extranet de Booking o MisterPlan (los avisos ya lo dicen) o sale solo si el huésped rellena su ficha.

## Siguiente paso
- Revisar una semana lo que propone el gerente en #p-tjm y pasarlo a activo (proyectos.json `modo`). Fase 3: crecimiento.

## Entorno
- Dependencias o variables nuevas desde la última sesión: ninguna.
