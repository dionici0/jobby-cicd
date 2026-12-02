import { EstatusPostulacion } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { estaEncendido } from "@/lib/interruptores";
import { permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { contarPorVacante, filtroPostulacionesSinAbrir } from "@/lib/notificaciones/postulacionesNuevas";
import { ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import type { FechaCalendario } from "@/lib/fechasChetumal";
import { recorrerPorLotes, resultadoVacio, type ContextoTrabajo, type ResultadoElemento, type ResultadoTrabajo } from "./lotes";

/** Cuántas vacantes lista el correo; el total cuenta todas. */
export const MAX_VACANTES_EN_RESUMEN = 5;

export function claveResumen(empresaId: number, hoy: FechaCalendario): string {
    return `resumen-postulaciones:${empresaId}:${hoy}`;
}

/** Textos del correo (provisionales). */
export function correoResumen(porVacante: Array<{ titulo: string; total: number }>) {
    const total = porVacante.reduce((suma, v) => suma + v.total, 0);
    const cuantas = total === 1 ? "1 postulación nueva" : `${total} postulaciones nuevas`;
    const lineas = porVacante.slice(0, MAX_VACANTES_EN_RESUMEN).map((v) => `• «${v.titulo}»: ${v.total}`);
    const resto = porVacante.length - MAX_VACANTES_EN_RESUMEN;
    if (resto > 0) lineas.push(resto === 1 ? "• y 1 vacante más" : `• y ${resto} vacantes más`);
    return {
        asunto: `Tienes ${cuantas} en Joby`,
        titulo: "Postulaciones nuevas",
        mensaje: `Recibiste ${cuantas} que todavía no abres:\n\n${lineas.join("\n")}\n\nEntra a Joby para revisarlas.`,
    };
}

/**
 * Una empresa: cuenta las postulaciones que terminaron su gracia después de la marca y hasta el inicio de la corrida
 * y siguen sin abrir. La marca (`resumenPostulacionesHasta`) se mueve con SQL directo para no cambiar `updatedAt`.
 */
async function resumirEmpresa(empresaId: number, hoy: FechaCalendario, corte: Date): Promise<ResultadoElemento> {
    return ejecutarTransaccionSeleccion(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
        const empresa = await tx.empresa.findUnique({
            where: { id: empresaId },
            select: {
                estatus_verificacion: true, primeraAprobacionAt: true, resumenPostulacionesHasta: true, nombre_comercial: true,
                usuario: { select: { correo: true, estadoCuenta: true } },
            },
        });
        // Solo mientras abrir el expediente la marque «Vista»: la suspendida no ve a sus candidatos (RN-EMP-07) y en
        // revisión no cambia su estado. La marca no se mueve: cuando vuelva a poder, lo que siga sin abrir sale en su
        // siguiente resumen (revisión de KAN-43)
        if (!empresa || empresa.usuario.estadoCuenta !== "ACTIVA" || !permisosEmpresa(empresa).avanzarCandidatos) return "omitido";

        const marca = empresa.resumenPostulacionesHasta;
        const filtro = filtroPostulacionesSinAbrir(empresaId, corte);
        const porVacante = await contarPorVacante(tx, {
            ...filtro, editableHasta: { lte: corte, ...(marca ? { gt: marca } : {}) },
        });
        // La marca nunca retrocede: dos corridas solapadas no vuelven a contar lo que ya salió en un resumen
        const moverMarca = () => tx.$executeRaw`
            UPDATE "Empresa" SET "resumenPostulacionesHasta" = GREATEST(
                COALESCE("resumenPostulacionesHasta", (${corte}::timestamptz AT TIME ZONE 'UTC')), (${corte}::timestamptz AT TIME ZONE 'UTC'))
            WHERE id = ${empresaId}`;
        // PM (2026-11-22): si no hubo postulaciones nuevas, no se manda
        if (porVacante.length === 0) {
            await moverMarca();
            return "omitido";
        }

        const creado = await tx.outboxEvento.createMany({
            data: [{
                ...correoResumen(porVacante),
                tipo: "RESUMEN_POSTULACIONES", postulacionId: null,
                destinatarioEmail: empresa.usuario.correo, destinatarioNombre: empresa.nombre_comercial,
                enlace: "/empresa/vacantes", enlaceTexto: "Ver mis vacantes", tipoColor: "INFO",
                claveDeduplicacion: claveResumen(empresaId, hoy), notBefore: corte, estado: "PENDIENTE",
            }],
            skipDuplicates: true,
        });
        // Una segunda corrida del mismo día no encola otro; lo que llegó entre las dos sale en el resumen de mañana
        if (creado.count !== 1) return "omitido";
        await moverMarca();
        return "procesado";
    });
}

/**
 * RN-NOT-03, RN-NOT-09 (DEC-053, KAN-43): una vez al día, cada empresa que tuvo postulaciones nuevas recibe un correo
 * con cuántas, por vacante. Sin IA: es un conteo. Se apaga con `INTERRUPTOR_RESUMEN_POSTULACIONES`.
 */
export async function enviarResumenesDePostulaciones({ hoy, presupuesto }: ContextoTrabajo, corte = new Date()): Promise<ResultadoTrabajo> {
    if (!estaEncendido("resumenPostulaciones")) return resultadoVacio();
    return recorrerPorLotes({
        trabajo: "resumenPostulaciones",
        presupuesto,
        buscarLote: (despuesDeId, tamano) => prisma.empresa.findMany({
            where: {
                id: { gt: despuesDeId },
                usuario: { estadoCuenta: "ACTIVA" },
                vacantes: { some: { postulaciones: { some: {
                    estatus: EstatusPostulacion.ENVIADA, editableHasta: { lte: corte }, estudianteId: { not: null },
                } } } },
            },
            select: { id: true },
            orderBy: { id: "asc" },
            take: tamano,
        }),
        procesar: (empresa) => resumirEmpresa(empresa.id, hoy, corte),
    });
}
