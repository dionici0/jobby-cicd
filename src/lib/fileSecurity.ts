import { MAX_BYTES_ARCHIVO } from "@/lib/limitesSubida";
/**
 * Utilidades de ciberseguridad para validación estricta de archivos en el servidor.
 * Protege contra:
 * - CWE-434: Unrestricted File Upload (subida de ejecutables, scripts o extensiones falsas)
 * - CWE-79: Cross-Site Scripting (XSS mediante archivos SVG o HTML manipulados)
 * - CWE-400: Uncontrolled Resource Consumption (DoS por payloads gigantes)
 */

export const TIPOS_IMAGEN_PERMITIDOS = [
    "image/jpeg",
    "image/png",
    "image/webp"
] as const;

export type TipoImagenPermitido = typeof TIPOS_IMAGEN_PERMITIDOS[number];

/**
 * Valida la firma binaria ("Magic Numbers") de una imagen en el Buffer de Node.js.
 * No confía en la extensión del archivo ni en la cabecera Content-Type enviada por el cliente.
 */
export function detectarTipoImagenPorBytes(buffer: Buffer): TipoImagenPermitido | null {
    if (!buffer || buffer.length < 12) {
        return null;
    }

    // JPEG / JPG: FF D8 FF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
        return "image/jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4E &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0D &&
        buffer[5] === 0x0A &&
        buffer[6] === 0x1A &&
        buffer[7] === 0x0A
    ) {
        return "image/png";
    }

    // WEBP: 'RIFF' en bytes 0-3 y 'WEBP' en bytes 8-11
    if (
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
}

/**
 * Valida si un buffer corresponde legítimamente a un documento PDF (%PDF-)
 */
export function detectarEsPdfPorBytes(buffer: Buffer): boolean {
    if (!buffer || buffer.length < 4) {
        return false;
    }
    // %PDF en ASCII es 0x25 0x50 0x44 0x46
    return buffer.subarray(0, 4).toString("ascii") === "%PDF";
}

/**
 * Valida de forma estricta una imagen recibida en una Server Action:
 * 1. Existencia y tamaño máximo.
 * 2. MIME type declarado (Allowlist).
 * 3. Firma binaria real (Magic Bytes) para evitar MIME spoofing o inyección de SVG/HTML maliciosos.
 */
export async function validarImagenSegura(
    archivo: File | null | undefined,
    maxBytes: number = 3 * 1024 * 1024
): Promise<{
    valido: boolean;
    error?: string;
    buffer?: Buffer;
    mimeType?: TipoImagenPermitido;
}> {
    if (!archivo || archivo.size === 0) {
        return { valido: false, error: "No se recibió ningún archivo de imagen." };
    }

    if (archivo.size > maxBytes) {
        const mb = Number((maxBytes / (1024 * 1024)).toFixed(1)); // «4», no «4.0»
        return { valido: false, error: `La imagen no debe pesar más de ${mb} MB.` };
    }

    // Comprobar MIME declarado (bloquea de inmediato SVG, HTML, ejecutables, etc.)
    if (!TIPOS_IMAGEN_PERMITIDOS.includes(archivo.type as TipoImagenPermitido)) {
        return {
            valido: false,
            error: "Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP (los archivos SVG no están permitidos por seguridad)."
        };
    }

    try {
        const arrayBuffer = await archivo.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Inspección profunda de Magic Bytes
        const tipoDetectado = detectarTipoImagenPorBytes(buffer);
        if (!tipoDetectado) {
            return {
                valido: false,
                error: "El archivo no contiene una estructura binaria de imagen válida o está dañado."
            };
        }

        return {
            valido: true,
            buffer,
            mimeType: tipoDetectado
        };
    } catch (e) {
        return { valido: false, error: "No se pudo procesar el archivo recibido." };
    }
}

/**
 * Valida de forma estricta un documento PDF recibido en el servidor.
 */
export async function validarPdfSeguro(
    archivo: File | null | undefined,
    maxBytes: number = MAX_BYTES_ARCHIVO
): Promise<{
    valido: boolean;
    error?: string;
    buffer?: Buffer;
}> {
    if (!archivo || archivo.size === 0) {
        return { valido: false, error: "No se proporcionó ningún archivo." };
    }

    if (archivo.size > maxBytes) {
        const mb = Number((maxBytes / (1024 * 1024)).toFixed(1)); // «4», no «4.0»
        return { valido: false, error: `El archivo no debe exceder ${mb} MB.` };
    }

    if (archivo.type !== "application/pdf") {
        return { valido: false, error: "Solo se permiten archivos en formato PDF." };
    }

    try {
        const arrayBuffer = await archivo.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        if (!detectarEsPdfPorBytes(buffer)) {
            return {
                valido: false,
                error: "El archivo no es un documento PDF válido o su cabecera está corrupta."
            };
        }

        return {
            valido: true,
            buffer
        };
    } catch (e) {
        return { valido: false, error: "No se pudo leer el contenido del PDF." };
    }
}
