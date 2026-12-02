import { PrismaClient } from "@prisma/client";
import { test } from "@playwright/test";
import { E2E } from "./entorno";

// Acceso directo a la base de prueba: para revisar lo que quedó guardado y para los atajos de tiempo
// (los 5 minutos de gracia, la fecha límite, los días sin respuesta) que no conviene esperar de verdad.

let cliente: PrismaClient | null = null;
export function bd(): PrismaClient {
    cliente ??= new PrismaClient({ datasourceUrl: E2E.bd });
    return cliente;
}

export async function usuarioPorCorreo(correo: string) {
    return bd().user.findUniqueOrThrow({ where: { correo }, include: { estudiante: true, empresa: true } });
}

export async function empresaPorCorreo(correo: string) {
    const usuario = await usuarioPorCorreo(correo);
    if (!usuario.empresa) throw new Error(`${correo} no es una empresa`);
    return usuario.empresa;
}

/** Atajo de tiempo: las postulaciones del estudiante ya pasaron sus 5 minutos de gracia (RN-POS-04). */
export async function pasarGracia(correoAlumno: string): Promise<void> {
    const usuario = await usuarioPorCorreo(correoAlumno);
    await bd().postulacion.updateMany({
        where: { estudianteId: usuario.estudiante!.id },
        data: { editableHasta: new Date(Date.now() - 1000) },
    });
}

/** La fecha de hoy en Chetumal como «AAAA-MM-DD». */
export function hoyEnChetumal(): string {
    return new Date().toLocaleDateString("en-CA", { timeZone: "America/Cancun" });
}

/** Una fecha de calendario como la guarda Joby (medianoche UTC del día), `dias` días después de hoy en Chetumal. */
export function fechaGuardada(dias: number): Date {
    const [a, m, d] = hoyEnChetumal().split("-").map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias));
}

/** Atajo de tiempo: mueve la fecha límite de una vacante de la empresa a hace `diasAtras` días. */
export async function moverFechaLimite(titulo: string, correoEmpresa: string, diasAtras: number): Promise<void> {
    const empresa = await empresaPorCorreo(correoEmpresa);
    const r = await bd().vacante.updateMany({ where: { titulo, empresaId: empresa.id }, data: { fecha_limite: fechaGuardada(-diasAtras) } });
    if (r.count !== 1) throw new Error(`No se encontró la vacante «${titulo}» de ${correoEmpresa}`);
}

/** Corre la tarea diaria real (/api/cron/diaria), como la llama Vercel Cron a la 1:00 de Chetumal. */
export async function correrTareaDiaria(): Promise<{ ok: boolean; trabajos: Record<string, { procesados: number }> }> {
    const r = await fetch(`${E2E.base}/api/cron/diaria`, { headers: { Authorization: `Bearer ${E2E.cronSecret}` } });
    const cuerpo = await r.json();
    if (!r.ok || !cuerpo.ok) throw new Error(`La tarea diaria respondió ${r.status}: ${JSON.stringify(cuerpo).slice(0, 300)}`);
    return cuerpo;
}

function aTexto(valor: unknown): string {
    if (valor === null || valor === undefined) return "—";
    if (valor instanceof Date) return valor.toISOString().replace("T", " ").slice(0, 19);
    if (typeof valor === "object") return JSON.stringify(valor);
    return String(valor);
}

/** Adjunta al reporte una tabla con lo que quedó en la base («BD · …»). */
export async function mostrarBD(titulo: string, filas: Record<string, unknown>[]): Promise<void> {
    const columnas = [...new Set(filas.flatMap((f) => Object.keys(f)))];
    const celdas = filas.map((f) => columnas.map((c) => aTexto(f[c])));
    const anchos = columnas.map((c, i) => Math.min(60, Math.max(c.length, ...celdas.map((fila) => fila[i].length))));
    const linea = (valores: string[]) => valores.map((v, i) => v.slice(0, 60).padEnd(anchos[i])).join(" | ");
    const cuerpo = filas.length
        ? [linea(columnas), anchos.map((a) => "-".repeat(a)).join("-+-"), ...celdas.map(linea)].join("\n")
        : "(sin filas)";
    await test.info().attach(`BD · ${titulo}`, { body: cuerpo, contentType: "text/plain" });
}
