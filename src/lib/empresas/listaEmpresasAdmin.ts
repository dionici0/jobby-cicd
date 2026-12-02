import type { EstatusEmpresa, Prisma } from "@prisma/client";
import { diasEntre, fechaEnChetumal, hoyEnChetumal } from "@/lib/fechasChetumal";

// HZ-18, RN-ADM-10 (KAN-47): pestañas, orden y espera de la lista de empresas del panel.
// RN-ADM-05 (PM, 2026-11-29): las desactivadas tienen su pestaña y no salen en las de su estado de verificación (una
// aprobada desactivada ya no es una «Aprobada» activa); «Todas» las muestra con su etiqueta.

export const TAMANO_PAGINA_EMPRESAS = 20;

export const PESTANAS_EMPRESAS = [
    { label: "Todas", value: "TODAS" },
    { label: "Sin enviar", value: "SIN_ENVIAR" },
    { label: "Pendientes", value: "PENDIENTE" },
    { label: "Requiere Cambios", value: "REQUIERE_CAMBIOS" },
    { label: "Aprobadas", value: "APROBADA" },
    { label: "Rechazadas", value: "RECHAZADA" },
    { label: "Suspendidas", value: "SUSPENDIDA" },
    { label: "Desactivadas", value: "DESACTIVADAS" },
] as const satisfies ReadonlyArray<{ label: string; value: "TODAS" | "DESACTIVADAS" | EstatusEmpresa }>;

export type PestanaEmpresas = (typeof PESTANAS_EMPRESAS)[number]["value"];

/** Una pestaña desconocida no rompe la página: muestra «Todas» (HZ-18). */
export function leerPestana(valor: unknown): PestanaEmpresas {
    return PESTANAS_EMPRESAS.find((pestana) => pestana.value === valor)?.value ?? "TODAS";
}

/** El `where` de cada pestaña. Lo usan la lista y los contadores del panel, para que cuenten lo mismo. */
export function filtroPestanaEmpresas(pestana: PestanaEmpresas): Prisma.EmpresaWhereInput {
    if (pestana === "TODAS") return {};
    if (pestana === "DESACTIVADAS") return { usuario: { estadoCuenta: "DESACTIVADA" } };
    return { estatus_verificacion: pestana, usuario: { estadoCuenta: { not: "DESACTIVADA" } } };
}

export function leerPagina(valor: unknown): number {
    const numero = Number(valor ?? "1");
    return Number.isInteger(numero) && numero > 0 ? numero : 1;
}

/**
 * RN-ADM-10 (DEC-051): en «Pendientes», de la que más espera a la más reciente, por la fecha de envío (editar la
 * empresa no la cambia). Las demás, por la última edición.
 */
export function ordenEmpresas(pestana: PestanaEmpresas): Prisma.EmpresaOrderByWithRelationInput[] {
    if (pestana === "PENDIENTE") return [{ solicitudEnviadaAt: { sort: "asc", nulls: "first" } }, { id: "asc" }];
    return [{ updatedAt: "desc" }, { id: "desc" }];
}

/** Días de calendario de Chetumal desde el envío (DEC-061). */
export function diasEsperando(enviadaAt: Date, ahora: Date = new Date()): number {
    return Math.max(0, diasEntre(fechaEnChetumal(enviadaAt), hoyEnChetumal(ahora)));
}

/** Texto provisional (fila 22 de «Detalles por definir»). */
export function textoEspera(dias: number): string {
    if (dias === 0) return "Enviada hoy";
    return dias === 1 ? "Lleva 1 día" : `Lleva ${dias} días`;
}
