// Qué servicio manda los correos de Joby (KAN-29). ZeptoMail es el definitivo (DEC-066).
//
// Resend sigue de respaldo mientras Zoho no deje agregar el dominio (error DE_150, PM 2026-11-23), para que se pueda seguir
// probando: sin ZEPTOMAIL_TOKEN y con RESEND_API_KEY, los correos salen por Resend como antes. Cuando ZeptoMail funcione
// basta poner su clave, que tiene prioridad; después se quitan RESEND_API_KEY y este respaldo.

export type ProveedorCorreo = { nombre: "ZeptoMail" | "Resend"; clave: string };

export function proveedorDeCorreo(): ProveedorCorreo | null {
    const zeptomail = process.env.ZEPTOMAIL_TOKEN?.trim();
    if (zeptomail) return { nombre: "ZeptoMail", clave: zeptomail };
    const resend = process.env.RESEND_API_KEY?.trim();
    if (resend) return { nombre: "Resend", clave: resend };
    return null;
}
