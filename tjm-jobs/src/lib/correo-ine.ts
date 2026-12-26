// The INE occupancy survey only applies when the INE writes: it is a sample. This recognises its mail; the alert
// itself (push + task) is raised by the database when the row lands in mail_import_log (migration 0090).
// The body may carry the questionnaire's access code, so only the period and the deadline are ever kept.

export interface CorreoIne {
    /** «SEGUNDA quincena de Diciembre 2024», as the INE writes it. */
    periodo?: string;
    /** «CINCO DÍAS siguientes a los que se refieren los datos». */
    plazo?: string;
    /** The INE is chasing a questionnaire that never arrived. */
    reclamacion: boolean;
}

/** Exact domain or a subdomain: «cine.es» or «ine.es.otro.com» do not count. */
export function esDelIne(direccion: string | undefined): boolean {
    return /@(?:[\w-]+\.)*ine\.es$/i.test((direccion || "").trim());
}

export function leerCorreoIne(asunto: string, texto: string): CorreoIne {
    const linea = (re: RegExp) => texto.replace(/\u00a0/g, " ").match(re)?.[1]?.replace(/\s+/g, " ").replace(/\.$/, "").trim().slice(0, 90) || undefined;
    return {
        periodo: linea(/Per[ií]odo de referencia:[ \t]*([^\r\n]+)/i),
        plazo: linea(/Plazo de remisi[oó]n:[ \t]*([^\r\n]+)/i),
        reclamacion: /reclamaci[oó]n|fuera de plazo/i.test(asunto),
    };
}
