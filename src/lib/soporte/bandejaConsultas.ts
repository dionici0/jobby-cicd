import type { PerfilConsulta, Prisma } from "@prisma/client";

// RN-NOT-10 (DEC-056, KAN-44): la bandeja de consultas del panel admin. «Atendidas» es el archivo (PM, 2026-11-23).

export const TAMANO_PAGINA_CONSULTAS = 20;

export type EstadoBandeja = "pendientes" | "atendidas";

export function leerFiltrosConsultas(params: { estado?: string; page?: string } | undefined) {
    const estado: EstadoBandeja = params?.estado === "atendidas" ? "atendidas" : "pendientes";
    const pagina = Math.max(1, Number.parseInt(params?.page ?? "1", 10) || 1);
    return { estado, pagina };
}

export function filtroConsultas(estado: EstadoBandeja): Prisma.ConsultaSoporteWhereInput {
    return estado === "atendidas" ? { atendidaAt: { not: null } } : { atendidaAt: null };
}

/** Pendientes: de la más antigua a la más reciente, para que ninguna se quede esperando. Atendidas: la última primero. */
export function ordenConsultas(estado: EstadoBandeja): Prisma.ConsultaSoporteOrderByWithRelationInput[] {
    return estado === "atendidas" ? [{ atendidaAt: "desc" }, { id: "desc" }] : [{ createdAt: "asc" }, { id: "asc" }];
}

export const SELECT_CONSULTA = {
    id: true, nombre: true, correo: true, perfil: true, mensaje: true, createdAt: true,
    atendidaAt: true, atendidaPorNombre: true,
} as const satisfies Prisma.ConsultaSoporteSelect;

export type ConsultaBandeja = {
    id: number;
    nombre: string;
    correo: string;
    perfil: PerfilConsulta;
    mensaje: string;
    createdAt: Date;
    atendidaAt: Date | null;
    atendidaPorNombre: string | null;
};

/** «Responder por correo»: abre el correo del admin dirigido a quien escribió. */
export function enlaceResponder(correo: string): string {
    return `mailto:${encodeURIComponent(correo).replace(/%40/g, "@")}?subject=${encodeURIComponent("Tu consulta en Joby")}`;
}

export function enlaceBandeja(estado: EstadoBandeja, pagina = 1): string {
    const params = new URLSearchParams({
        ...(estado === "atendidas" ? { estado } : {}),
        ...(pagina > 1 ? { page: String(pagina) } : {}),
    });
    const consulta = params.toString();
    return consulta ? `/admin/consultas?${consulta}` : "/admin/consultas";
}
