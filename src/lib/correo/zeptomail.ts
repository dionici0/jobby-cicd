import { createHash } from "node:crypto";

// Envío por el API de ZeptoMail (Zoho CPaaS desde 2026-09; DEC-066, KAN-29). Pago por uso: cada destinatario gasta un
// correo del crédito. La clave del Agent va en ZEPTOMAIL_TOKEN y nunca se escribe en el registro ni en los errores.

export const URL_API_ZEPTOMAIL = "https://cpaas.zoho.com/v1.1/email";
export const REMITENTE_POR_DEFECTO = "no-reply@jobychetumal.online";
export const NOMBRE_REMITENTE = "Joby";
const ESPERA_MAXIMA_MS = 10_000;

export interface EnvioCorreo {
    to: string;
    subject: string;
    html: string;
    texto: string;
    /** Clave antiduplicados de Zoho (hasta 100 caracteres; recomiendan un UUID). Vale 24 horas. */
    idempotencyKey?: string;
}

export type ResultadoEnvio = { success: true; id?: string } | { success: false; error: string };

/**
 * Convierte cualquier texto en una clave con forma de UUID versión 5 (RFC 9562), siempre la misma para el mismo texto.
 * Zoho recomienda un UUID; así la cola no depende de qué otros caracteres acepte.
 */
export function claveAntiduplicados(texto: string): string {
    const h = createHash("sha256").update(texto).digest("hex");
    const variante = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function encabezadoAutorizacion(token: string): string {
    const limpio = token.trim();
    // La consola de Zoho muestra la clave con su prefijo en los ejemplos; se acepta copiada de las dos formas
    return /^Zoho-enczapikey\s/i.test(limpio) ? limpio : `Zoho-enczapikey ${limpio}`;
}

type Detalle = { code?: unknown; message?: unknown; target?: unknown };
type RespuestaZoho = {
    request_id?: unknown;
    code?: unknown;
    message?: unknown;
    details?: Detalle[];
    data?: { error_code?: unknown; message?: unknown } | unknown[];
    error?: { code?: unknown; message?: unknown; details?: Detalle[] };
};

function texto(valor: unknown): string | null {
    return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

/** Zoho responde los errores con tres formas distintas: `error.details[]`, `data.message` y `details[]` sueltos. */
function describirError(cuerpo: RespuestaZoho | null): { codigo: string | null; mensaje: string | null; detalle: string | null } {
    if (!cuerpo) return { codigo: null, mensaje: null, detalle: null };
    const detalles = cuerpo.error?.details ?? cuerpo.details ?? [];
    const primero = detalles[0];
    const data = cuerpo.data && !Array.isArray(cuerpo.data) ? cuerpo.data : null;
    return {
        codigo: texto(cuerpo.error?.code) ?? texto(cuerpo.code) ?? texto(data?.error_code),
        mensaje: texto(primero?.message) ?? texto(cuerpo.error?.message) ?? texto(data?.message) ?? texto(cuerpo.message),
        detalle: texto(primero?.code),
    };
}

/** Zoho ya recibió un correo con esta misma clave: salió antes, aunque Joby no alcanzó a marcarlo. */
function esDuplicado(cuerpo: RespuestaZoho | null): boolean {
    const detalles = cuerpo?.error?.details ?? cuerpo?.details ?? [];
    return detalles.some((detalle) => detalle.code === "SM_158");
}

/** Un salto de línea o un carácter de control (clave pegada con corte de línea) haría que `fetch` la escriba en su error. */
function claveValida(token: string): boolean {
    return /^[\x21-\x7e]+( [\x21-\x7e]+)?$/.test(token.trim());
}

export async function enviarConZeptoMail(envio: EnvioCorreo, token: string): Promise<ResultadoEnvio> {
    if (!claveValida(token)) {
        return { success: false, error: "ZEPTOMAIL_TOKEN tiene espacios, saltos de línea u otros caracteres que no van en una clave. Cópiala de nuevo." };
    }
    const url = process.env.ZEPTOMAIL_API_URL?.trim() || URL_API_ZEPTOMAIL;
    const remitente = process.env.CORREO_REMITENTE?.trim() || REMITENTE_POR_DEFECTO;
    const cuerpo = {
        from: { address: remitente, name: NOMBRE_REMITENTE },
        to: [{ email_address: { address: envio.to } }],
        subject: envio.subject,
        htmlbody: envio.html,
        textbody: envio.texto,
        track_opens: false,
        track_clicks: false,
        ...(envio.idempotencyKey ? { idempotency_key: envio.idempotencyKey } : {}),
    };

    let respuesta: Response;
    try {
        respuesta = await fetch(url, {
            method: "POST",
            headers: {
                Authorization: encabezadoAutorizacion(token),
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify(cuerpo),
            signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
        });
    } catch (error) {
        const tiempoAgotado = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        // Por si acaso, la clave nunca sale en el error: se guarda en la cola y se escribe en el registro
        const detalle = (error instanceof Error ? error.message : String(error)).split(token.trim()).join("[clave]");
        return {
            success: false,
            error: tiempoAgotado
                ? `ZeptoMail no respondió en ${ESPERA_MAXIMA_MS / 1000} segundos.`
                : `No se pudo conectar con ZeptoMail: ${detalle}`,
        };
    }

    let datos: RespuestaZoho | null = null;
    try {
        datos = (await respuesta.json()) as RespuestaZoho;
    } catch {
        // Sin cuerpo JSON (por ejemplo, un 401 o una página de error del proxy)
    }

    if (respuesta.ok) return { success: true, id: texto(datos?.request_id) ?? undefined };
    if (envio.idempotencyKey && esDuplicado(datos)) return { success: true, id: undefined };

    const { codigo, mensaje, detalle } = describirError(datos);
    const partes = [codigo, detalle].filter(Boolean).join("/");
    return {
        success: false,
        error: `ZeptoMail respondió ${respuesta.status}${partes ? ` (${partes})` : ""}: ${mensaje ?? "sin detalle"}`,
    };
}
