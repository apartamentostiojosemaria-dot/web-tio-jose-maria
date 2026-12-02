// Cron cada 10 minutos: lee el Gmail del negocio y apunta lo que MisterPlan
// avisa por correo (reserva nueva de cualquier canal, cancelación o
// modificación desde Booking, confirmación del motor web).
//
// Por qué existe: Booking entra por XML a MisterPlan y no da iCal mientras
// MisterPlan sea el channel manager (§7 decies del plan). Sin esto, una
// reserva de Booking solo llega al sistema si alguien la apunta a mano
// (Adrián: 3 días sin apuntar; Carmen López: 4 días cancelada sin saberlo).
//
// Idempotente por Message-ID (mail_import_log). Lo que no sabe apuntar lo
// deja marcado y avisa por correo. La lógica vive en ../lib/misterplan-importador.ts
// para poder probarla en seco desde fuera de Trigger.dev.

import { schedules, logger } from "@trigger.dev/sdk";
import { importarCorreosMisterPlan } from "../lib/misterplan-importador.js";

export const misterplanCorreo = schedules.task({
    id: "misterplan-correo",
    cron: "*/10 * * * *",
    maxDuration: 120,
    // 2-dic-2026 01:00 UTC: one run was killed with TASK_PROCESS_OOM_KILLED before the attempt even started
    // (no «Attempt 1» span, nothing pending in the mailbox, 6 headers in the window) and Trigger.dev does not
    // retry an OOM by default, so that pass was simply lost. Normal passes stay on small-1x (0.5 GB, 5-10 s);
    // an OOM now retries once on small-2x (1 GB). Big mail is never downloaded (TAMANO_MAX_BYTES).
    machine: "small-1x",
    retry: { maxAttempts: 2, outOfMemory: { machine: "small-2x" } },
    run: async (payload) => {
        logger.info("[misterplan-correo] start", { scheduledAt: payload.timestamp });
        const r = await importarCorreosMisterPlan({
            log: (msg, data) => logger.info(msg, data as Record<string, unknown> | undefined),
        });
        logger.info("[misterplan-correo] done", { leidos: r.leidos, procesados: r.procesados, acciones: r.acciones, atencion: r.atencion.length, cortada: !!r.cortada });
        return { leidos: r.leidos, procesados: r.procesados, acciones: r.acciones, atencion: r.atencion, cortada: !!r.cortada };
    },
});
