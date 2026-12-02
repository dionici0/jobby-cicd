// DEC-094: el CV con IA usa MiniMax, salvo `IA_PROVEEDOR=gemini` (la versión gratuita de Gemini para la presentación).
// Las rutas llaman a `llamarIa` y no saben qué proveedor contesta.
import { llamarGemini, modeloGemini } from "./gemini";
import type { PeticionIa, RespuestaIa } from "./llamadaIa";
import { MODELO_MINIMAX, llamarMiniMax } from "./minimax";

type Entorno = Record<string, string | undefined>;

const PROVEEDORES = {
    minimax: { nombre: "MiniMax", modelo: () => MODELO_MINIMAX, llamar: llamarMiniMax, clave: "MINIMAX_API_KEY" },
    gemini: { nombre: "Google Gemini", modelo: modeloGemini, llamar: llamarGemini, clave: "GEMINI_API_KEY" },
} as const;

export type ProveedorIa = keyof typeof PROVEEDORES;

function valorProveedor(entorno: Entorno): string {
    return entorno.IA_PROVEEDOR?.trim().toLowerCase() ?? "";
}

export function proveedorIa(entorno: Entorno = process.env): ProveedorIa {
    return valorProveedor(entorno) === "gemini" ? "gemini" : "minimax";
}

/** `IA_PROVEEDOR` trae algo que no es un proveedor (por ejemplo `google`): se usa MiniMax y la revisión lo avisa. */
export function proveedorIaDesconocido(entorno: Entorno = process.env): boolean {
    const valor = valorProveedor(entorno);
    return valor !== "" && !(valor in PROVEEDORES);
}

/** El nombre que ven el estudiante (aviso de privacidad) y el PM (revisión de producción). */
export function nombreProveedorIa(entorno: Entorno = process.env): string {
    return PROVEEDORES[proveedorIa(entorno)].nombre;
}

/** La variable con la clave del proveedor elegido. */
export function claveProveedorIa(entorno: Entorno = process.env): string {
    return PROVEEDORES[proveedorIa(entorno)].clave;
}

/** El modelo que contesta, para el registro de uso (`AIUsageLog`). */
export function modeloIa(): string {
    return PROVEEDORES[proveedorIa()].modelo();
}

export function llamarIa(peticion: PeticionIa): Promise<RespuestaIa> {
    return PROVEEDORES[proveedorIa()].llamar(peticion);
}
