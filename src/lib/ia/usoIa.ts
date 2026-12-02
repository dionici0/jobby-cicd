import { prisma } from "@/lib/prisma";
import {
    formatearFechaCalendario, hoyEnChetumal, inicioDelDiaEnChetumal, sumarDias, type FechaCalendario,
} from "@/lib/fechasChetumal";
import { modeloIa } from "./proveedorIa";

// RN-GEN-02 (KAN-48, PM 2026-11-23): límite provisional del CV con IA por estudiante, «después evaluaremos». Cuenta en
// la zona de Chetumal (DEC-061). La fila de `AIUsageLog` se crea antes de llamar a la IA, con la fila del usuario
// bloqueada, así dos peticiones a la vez no pasan el límite; si la IA falla, se borra y no cuenta.

export type AccionIa = "CV_PDF_PARSE" | "CV_ASSISTANT";
type Periodo = "mes" | "dia";

export const LIMITES_IA: Record<AccionIa, { limite: number; periodo: Periodo }> = {
    /** Analizar un CV para importar sus datos al perfil. */
    CV_PDF_PARSE: { limite: 3, periodo: "mes" },
    /** Un mensaje al asistente del generador de CV. */
    CV_ASSISTANT: { limite: 4, periodo: "dia" },
};

export interface UsoIa {
    limite: number;
    usados: number;
    restantes: number;
    renuevaEl: FechaCalendario;
}

/** Desde cuándo cuenta el periodo actual y qué día se renueva (día o mes calendario de Chetumal). */
export function periodoDeUso(periodo: Periodo, ahora: Date = new Date()): { desde: Date; renuevaEl: FechaCalendario } {
    const hoy = hoyEnChetumal(ahora);
    if (periodo === "dia") return { desde: inicioDelDiaEnChetumal(hoy), renuevaEl: sumarDias(hoy, 1) };
    const [anio, mes] = hoy.split("-").map(Number);
    const primeroDelMes = `${hoy.slice(0, 7)}-01`;
    const siguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;
    return { desde: inicioDelDiaEnChetumal(primeroDelMes), renuevaEl: siguiente };
}

export async function consultarUsoIa(usuarioId: number, accion: AccionIa, ahora: Date = new Date()): Promise<UsoIa> {
    const { limite, periodo } = LIMITES_IA[accion];
    const { desde, renuevaEl } = periodoDeUso(periodo, ahora);
    const usados = await prisma.aIUsageLog.count({ where: { usuarioId, action: accion, createdAt: { gte: desde } } });
    return { limite, usados, restantes: Math.max(0, limite - usados), renuevaEl };
}

export type ReservaIa = { ok: true; id: number; restantes: number } | { ok: false; renuevaEl: FechaCalendario };

export async function reservarUsoIa(usuarioId: number, accion: AccionIa, ahora: Date = new Date()): Promise<ReservaIa> {
    const { limite, periodo } = LIMITES_IA[accion];
    const { desde, renuevaEl } = periodoDeUso(periodo, ahora);
    return prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${usuarioId} FOR UPDATE`;
        const usados = await tx.aIUsageLog.count({ where: { usuarioId, action: accion, createdAt: { gte: desde } } });
        if (usados >= limite) return { ok: false as const, renuevaEl };
        const fila = await tx.aIUsageLog.create({ data: { usuarioId, action: accion, modelUsed: modeloIa() } });
        return { ok: true as const, id: fila.id, restantes: limite - usados - 1 };
    });
}

export async function registrarTokensUsoIa(id: number, tokens: { tokensEntrada: number; tokensSalida: number }): Promise<void> {
    await prisma.aIUsageLog.update({ where: { id }, data: { tokensInput: tokens.tokensEntrada, tokensOutput: tokens.tokensSalida } });
}

/** La IA falló: ese intento no cuenta. */
export async function liberarUsoIa(id: number): Promise<void> {
    await prisma.aIUsageLog.deleteMany({ where: { id } });
}

function cuandoSeRenueva(accion: AccionIa, renuevaEl: FechaCalendario): string {
    return LIMITES_IA[accion].periodo === "dia" ? "mañana" : `el ${formatearFechaCalendario(renuevaEl, "diaMesLargo")}`;
}

export function mensajeLimiteIa(accion: AccionIa, renuevaEl: FechaCalendario): string {
    const { limite } = LIMITES_IA[accion];
    const renueva = cuandoSeRenueva(accion, renuevaEl);
    return accion === "CV_PDF_PARSE"
        ? `Ya usaste tus ${limite} análisis de CV con IA de este mes. Se renuevan ${renueva}.`
        : `Ya usaste tus ${limite} mensajes con el asistente de hoy. Se renuevan ${renueva}.`;
}

export function textoUsoIa(accion: AccionIa, uso: Pick<UsoIa, "limite" | "restantes" | "renuevaEl">): string {
    if (uso.restantes <= 0) return mensajeLimiteIa(accion, uso.renuevaEl);
    return accion === "CV_PDF_PARSE"
        ? `Te quedan ${uso.restantes} de ${uso.limite} análisis este mes.`
        : `Te quedan ${uso.restantes} de ${uso.limite} mensajes hoy.`;
}
