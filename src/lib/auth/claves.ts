import { createHmac } from "node:crypto";
import { getSecreto } from "@/lib/env";

// Claves derivadas de SESSION_SECRET, una por uso. Cada uso tiene su propia clave, así que un token
// firmado para uno no sirve para otro ni como sesión. Además, no hace falta otra variable de entorno
// (RN-CTA-15). Solo corre en el servidor de Node; el middleware (Edge) no las usa.
export type UsoClave =
    | "registro-pendiente:cookie"
    | "registro-pendiente:app"
    | "limite-intentos:conexion"
    | "cambio-correo:codigo"
    | "limite-envios:soporte";

export function derivarClave(uso: UsoClave): Uint8Array {
    return new Uint8Array(createHmac("sha256", getSecreto("SESSION_SECRET")).update(`joby:${uso}`).digest());
}

/** HMAC en hexadecimal de un valor, con la clave del uso. Sirve para guardar datos sin dejarlos en claro. */
export function huella(uso: UsoClave, valor: string): string {
    return createHmac("sha256", derivarClave(uso)).update(valor).digest("hex");
}
