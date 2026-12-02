import { headers } from "next/headers";

export const CONEXION_DESCONOCIDA = "desconocida";

type Encabezados = Pick<Headers, "get">;

/**
 * IP de quien hace la petición (RN-CTA-18, nivel 1). En Vercel, `x-forwarded-for` lo escribe la
 * plataforma y no se puede falsificar desde el cliente; se toma la primera dirección.
 */
export function ipDeEncabezados(encabezados: Encabezados): string {
    const reenviada = encabezados.get("x-forwarded-for")?.split(",")[0]?.trim();
    const real = encabezados.get("x-real-ip")?.trim();
    return reenviada || real || CONEXION_DESCONOCIDA;
}

/** IP de la petición actual, para Server Actions. */
export async function ipDeLaPeticion(): Promise<string> {
    return ipDeEncabezados(await headers());
}
