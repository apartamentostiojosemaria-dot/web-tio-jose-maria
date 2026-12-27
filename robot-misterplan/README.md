# Robot TJM → MisterPlan

Traslada a MisterPlan, como bloqueos por noche, lo que se apunta o se cierra en el panel de TJM, para que
MisterPlan cierre Booking y Airbnb. No lleva datos del huésped: solo el código `TJM-…`.

- **Vive en** `srv923085`, servicio `robot-misterplan` (usuario sin privilegios), carpeta `/opt/robot-misterplan`.
- **Qué hacer** se lo dice la base (`tjm_mp_robot_tarea`, migración 0087): estado deseado contra lo que se ve.
- **Qué ha visto** lo cuenta con `tjm_mp_robot_parte`. Nunca da por hecho un cierre sin releer el planning.
- **Solo quita** bloqueos con título `TJM-…` cuyo número esté apuntado en `misterplan_noches`.
- **Interruptor:** `update misterplan_robot set activo = false where id;`
- **Avisos:** `tjm_mp_vigilar` (cada 5 min) al móvil si algo lleva 10 min sin pasar o el robot no responde.

## Si MisterPlan pide activar el dispositivo

El robot lo intenta **una vez** (un solo correo «Acceso desde un nuevo dispositivo» con `X11;Linuxx86_64` y la IP del
servidor) y espera. Vuelve a entrar solo cuando llega al buzón un «Navegador autenticado», o al día siguiente.
El enlace caduca. Para pedir uno nuevo: `update misterplan_robot set rechazo_at = null where id;`
El 26-dic-2026 MisterPlan olvidó a la vez el robot y el móvil de la familia; reintentar sin parar llenó el buzón de avisos.

## Instalar o actualizar

    tar cf - --exclude node_modules . | ssh SERVIDOR 'rm -rf /root/robot-misterplan-subida && mkdir /root/robot-misterplan-subida && tar xf - -C /root/robot-misterplan-subida && bash /root/robot-misterplan-subida/instalar/instalar.sh'

El usuario y la clave los pone una persona con `pegar-clave.py` ejecutado en el servidor (`/etc/robot-misterplan/`).
Ojo: el usuario de entrada NO es el nombre que MisterPlan enseña arriba a la derecha. Si MisterPlan pide validar el navegador, lo valida una persona.

## Otro alojamiento con MisterPlan

Cambia `config.json` (establecimiento, apartamentos → `id_habitacion_base`) y aplica 0087-0089 en su base.
