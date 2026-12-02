import { anioEnChetumal } from "@/lib/fechasChetumal";
import { urlDeLaApp } from "@/lib/urlApp";

// Plantilla única de los correos de Joby (RN-NOT-01, KAN-29). Todo texto entra escapado (HZ-71): el mensaje de una
// empresa, su nombre comercial o el título de una vacante llegan como texto, nunca como HTML.

export type TipoCorreo = "SUCCESS" | "WARNING" | "DANGER" | "INFO";

export interface ContenidoCorreo {
    title: string;
    message: string;
    buttonText?: string;
    buttonUrl?: string;
    /** Código de verificación: va en un recuadro grande, debajo del mensaje. */
    codigo?: string;
    /** Texto chico debajo del código, por ejemplo cuándo vence y «Si no fuiste tú». */
    nota?: string;
    type?: TipoCorreo;
}

const COLORES: Record<TipoCorreo, { bg: string; text: string }> = {
    SUCCESS: { bg: "#0d9488", text: "#ccfbf1" }, // Teal
    WARNING: { bg: "#d97706", text: "#fef3c7" }, // Amber
    DANGER: { bg: "#dc2626", text: "#fee2e2" }, // Red
    INFO: { bg: "#4f46e5", text: "#e0e7ff" }, // Indigo
};

const CARACTERES_HTML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escaparHtml(texto: string): string {
    return texto.replace(/[&<>"']/g, (caracter) => CARACTERES_HTML[caracter]);
}

function origenDe(url: string | undefined): string | null {
    if (!url) return null;
    try {
        return new URL(url.includes("://") ? url : `https://${url}`).origin;
    } catch {
        return null;
    }
}

/** Orígenes desde los que Joby arma sus enlaces: los mismos que puede devolver `urlDeLaApp()`. */
function origenesDeJoby(): Set<string> {
    const candidatos = [
        process.env.NEXT_PUBLIC_APP_URL,
        process.env.VERCEL_PROJECT_PRODUCTION_URL,
        process.env.VERCEL_URL,
        urlDeLaApp(),
    ];
    return new Set(candidatos.map(origenDe).filter((origen): origen is string => origen !== null));
}

/**
 * El botón de un correo solo lleva a Joby (HZ-71). Una ruta relativa se arma con `urlDeLaApp()`; una dirección completa
 * vale si su origen es el de Joby. Cualquier otra cosa (otro sitio, `javascript:`, `mailto:`) devuelve `null`.
 */
export function enlaceDeJoby(url: string | undefined): string | null {
    if (!url?.trim()) return null;
    const limpia = url.trim();
    try {
        // Una ruta relativa se resuelve y se revisa igual que una dirección completa: el parser trata `\` como `/` y
        // quita tabuladores y saltos de línea, así que «/\otro.com» terminaría en otro sitio (revisión de KAN-29)
        const destino = limpia.startsWith("/") ? new URL(limpia, `${urlDeLaApp()}/`) : new URL(limpia);
        if ((destino.protocol === "https:" || destino.protocol === "http:") && origenesDeJoby().has(destino.origin)) {
            return destino.href;
        }
    } catch {
        // No es una dirección válida
    }
    return null;
}

const PIE = "Este es un correo transaccional generado automáticamente por Joby UTCH.";

/** HTML y texto plano de un correo. El botón ya debe venir revisado con `enlaceDeJoby`. */
export function armarCorreo(contenido: ContenidoCorreo): { html: string; texto: string } {
    const { title, message, buttonText, buttonUrl, codigo, nota } = contenido;
    const color = COLORES[contenido.type ?? "INFO"] ?? COLORES.INFO;
    const anio = anioEnChetumal();
    const conBoton = Boolean(buttonUrl && buttonText);

    const recuadroCodigo = codigo ? `
                      <table border="0" cellspacing="0" cellpadding="0" style="margin:0 auto 30px; background-color:#f8fafc; border:2px dashed ${color.bg}; border-radius:12px;">
                        <tr>
                          <td align="center" style="padding: 20px 40px;">
                            <span style="font-size:38px; font-weight:900; color:#1f2937; letter-spacing:10px;">${escaparHtml(codigo)}</span>
                          </td>
                        </tr>
                      </table>` : "";

    const parrafoNota = nota ? `
                      <p style="color:#64748b; font-size:14px; line-height:1.5; margin:0; white-space: pre-line;">${escaparHtml(nota)}</p>` : "";

    const boton = conBoton ? `
                      <div style="margin-top: 30px;">
                        <a href="${escaparHtml(buttonUrl as string)}" style="background-color:${color.bg}; color:#ffffff; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 14px; display: inline-block; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
                          ${escaparHtml(buttonText as string)}
                        </a>
                      </div>` : "";

    const html = `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0; padding:0; background-color:#f4f4f5; font-family:'Helvetica Neue', Helvetica, Arial, sans-serif;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color:#f4f4f5; padding: 40px 0;">
    <tr>
      <td align="center">
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color:#ffffff; border-radius:12px; overflow:hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);">
          <tr>
            <td align="center" style="background-color:${color.bg}; padding:30px 0;">
              <h1 style="color:#ffffff; margin:0; font-size:28px; font-weight:bold; letter-spacing:1px; font-style:italic;">Joby</h1>
              <p style="color:${color.text}; margin:5px 0 0 0; font-size:14px; font-weight:500;">Bolsa de Trabajo UT Chetumal</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 40px 30px; text-align:center;">
              <h2 style="color:#1f2937; font-size:24px; margin:0 0 20px; font-weight:bold;">${escaparHtml(title)}</h2>
              <p style="color:#4b5563; font-size:16px; line-height:1.6; margin:0 0 30px; white-space: pre-line;">${escaparHtml(message)}</p>${recuadroCodigo}${parrafoNota}${boton}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc; padding:20px 30px; text-align:center; border-top:1px solid #e2e8f0;">
              <p style="color:#94a3b8; font-size:12px; margin:0; line-height:1.5;">
                ${PIE}<br/><br/>
                &copy; ${anio} Joby. Plataforma Oficial UT Chetumal.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const texto = [
        title,
        message,
        codigo ? `Código: ${codigo}` : null,
        nota ?? null,
        conBoton ? `${buttonText}: ${buttonUrl}` : null,
        `—\n${PIE}\n© ${anio} Joby. Plataforma Oficial UT Chetumal.`,
    ].filter((parte): parte is string => Boolean(parte)).join("\n\n");

    return { html, texto };
}
