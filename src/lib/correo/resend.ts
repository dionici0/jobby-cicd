import { NOMBRE_REMITENTE, REMITENTE_POR_DEFECTO, type EnvioCorreo, type ResultadoEnvio } from "./zeptomail";

// Respaldo temporal por el API de Resend, mientras ZeptoMail no esté listo (ver `proveedor.ts`). Sin el paquete `resend`:
// es un solo `POST`, así `next build` no necesita la clave (HZ-87). La clave va en RESEND_API_KEY y nunca se escribe en
// el registro ni en los errores.

export const URL_API_RESEND = "https://api.resend.com/emails";
const ESPERA_MAXIMA_MS = 10_000;

type RespuestaResend = { id?: unknown; name?: unknown; message?: unknown };

function texto(valor: unknown): string | null {
    return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

export async function enviarConResend(envio: EnvioCorreo, clave: string): Promise<ResultadoEnvio> {
    const limpia = clave.trim();
    // Un salto de línea o un carácter de control haría que `fetch` escriba la clave en su error
    if (!/^[\x21-\x7e]+$/.test(limpia)) {
        return { success: false, error: "RESEND_API_KEY tiene espacios, saltos de línea u otros caracteres que no van en una clave. Cópiala de nuevo." };
    }
    const remitente = process.env.CORREO_REMITENTE?.trim() || REMITENTE_POR_DEFECTO;

    let respuesta: Response;
    try {
        respuesta = await fetch(URL_API_RESEND, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${limpia}`,
                "Content-Type": "application/json",
                // Resend la guarda 24 horas: el mismo correo reintentado no sale dos veces
                ...(envio.idempotencyKey ? { "Idempotency-Key": envio.idempotencyKey } : {}),
            },
            body: JSON.stringify({
                from: `${NOMBRE_REMITENTE} <${remitente}>`,
                to: [envio.to],
                subject: envio.subject,
                html: envio.html,
                text: envio.texto,
            }),
            signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
        });
    } catch (error) {
        const tiempoAgotado = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        const detalle = (error instanceof Error ? error.message : String(error)).split(limpia).join("[clave]");
        return {
            success: false,
            error: tiempoAgotado
                ? `Resend no respondió en ${ESPERA_MAXIMA_MS / 1000} segundos.`
                : `No se pudo conectar con Resend: ${detalle}`,
        };
    }

    let datos: RespuestaResend | null = null;
    try {
        datos = (await respuesta.json()) as RespuestaResend;
    } catch {
        // Sin cuerpo JSON
    }

    if (respuesta.ok) return { success: true, id: texto(datos?.id) ?? undefined };
    const nombre = texto(datos?.name);
    // La misma clave con otro contenido (por ejemplo, la plantilla cambió entre intentos): el correo ya salió la primera vez
    if (envio.idempotencyKey && respuesta.status === 409 && nombre === "invalid_idempotent_request") {
        return { success: true, id: undefined };
    }
    return {
        success: false,
        error: `Resend respondió ${respuesta.status}${nombre ? ` (${nombre})` : ""}: ${texto(datos?.message) ?? "sin detalle"}`,
    };
}
