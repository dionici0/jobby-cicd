"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorial, type EmpresaEnHistorial } from "@/lib/cuentas/empresaEnHistorial";
import { USUARIO_NO_DISPONIBLE, estudianteVisible } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

// DEC-090: con las acreditaciones apagadas (RN-GEN-01), estas acciones se niegan sin tocar la base

export interface EstadiaAcreditadaItem {
    id: number;
    postulacionId: number;
    puestoFuncion: string;
    tipo: string;
    fechaInicio: Date | string;
    fechaFin?: Date | string | null;
    esActual: boolean;
    estatusConfirmacion: string;
    habilidades: string[];
    competenciasAcreditadas: string[];
    ratingEmpresa?: number | null;
    comentarioEmpresa?: string | null;
    recordatorioEnviadoAt?: Date | string | null;
    acreditadaAt?: Date | string | null;
    compartidaEnMuro: boolean;
    puedeRecordar: boolean;
    horasRestantesCooldown: number;
    estaEnCurso?: boolean;
    esRechazada?: boolean;
    esConfirmada?: boolean;
    contadorRecordatorios?: number;
    /** RN-GEN-05: con `disponible: false` llega sin nombre ni logo. */
    empresa: EmpresaEnHistorial;
    vacante: {
        id: number;
        titulo: string;
        tipo_contrato: string;
        modalidad: string;
        habilidades_req: string[];
    };
}

/**
 * Obtiene las estadías y prácticas vinculadas a postulaciones aceptadas en Joby para el estudiante autenticado.
 * Solo lee: desde KAN-41 (DEC-065) no crea experiencias ni las acredita sola.
 */
export async function obtenerEstadiasYPostulacionesAceptadasAction(): Promise<EstadiaAcreditadaItem[]> {
    if (!estaEncendido("acreditaciones")) return [];
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return [];
    }

    // 1. Obtener todas las postulaciones ACEPTADAS del estudiante
    const postulacionesAceptadas = await prisma.postulacion.findMany({
        where: {
            estudianteId: usuario.estudiante.id,
            estatus: "ACEPTADA"
        },
        include: {
            vacante: {
                include: {
                    empresa: { select: SELECT_EMPRESA_HISTORIAL }
                }
            }
        },
        orderBy: { updatedAt: "desc" }
    });

    const resultado: EstadiaAcreditadaItem[] = [];
    const ahora = Date.now();
    const COOLDOWN_MS = 48 * 60 * 60 * 1000; // 48 horas

    // Buscar experiencias existentes vinculadas a estas postulaciones
    const postIds = postulacionesAceptadas.map(p => p.id);
    const expsExistentes = await prisma.experienciaEstudiante.findMany({
        where: {
            estudianteId: usuario.estudiante.id,
            postulacionId: { in: postIds }
        },
        include: {
            empresa: { select: SELECT_EMPRESA_HISTORIAL }
        }
    });

    const expsPorPostulacion = new Map<number, typeof expsExistentes[0]>();
    expsExistentes.forEach(e => {
        if (e.postulacionId) expsPorPostulacion.set(e.postulacionId, e);
    });

    for (const post of postulacionesAceptadas) {
        // DEC-065 (HZ-61): Joby ya no crea la experiencia al seleccionar; solo se muestran las que existen
        const exp = expsPorPostulacion.get(post.id);
        if (!exp) continue;

        // 3. Calcular estado de la estadía y reglas de recordatorio
        const esConfirmada = ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"].includes(exp.estatusConfirmacion);
        const esRechazada = exp.estatusConfirmacion === "RECHAZADA_EMPRESA";

        const DIAS_MINIMOS_ESTADIA_MS = 30 * 24 * 60 * 60 * 1000;
        const fechaFinReal = exp.fechaFin ? new Date(exp.fechaFin).getTime() : null;
        const fechaInicioMs = new Date(exp.fechaInicio).getTime();
        const tiempoTranscurrido = ahora - fechaInicioMs;

        // Está en curso si tiene fechaFin en el futuro O han transcurrido menos de 30 días
        const estaEnCurso = (fechaFinReal !== null && fechaFinReal > ahora) || (fechaFinReal === null && tiempoTranscurrido < DIAS_MINIMOS_ESTADIA_MS);

        // DEC-065 (HZ-59, HZ-79): sin acreditación automática; solo la empresa o la escuela confirman
        const estatusFinal = exp.estatusConfirmacion;

        let puedeRecordar = true;
        let horasRestantesCooldown = 0;

        if (esConfirmada || esRechazada || estaEnCurso) {
            puedeRecordar = false;
        } else if (exp.recordatorioEnviadoAt) {
            const envioMs = new Date(exp.recordatorioEnviadoAt).getTime();
            const transcurrido = ahora - envioMs;
            if (transcurrido < COOLDOWN_MS) {
                puedeRecordar = false;
                horasRestantesCooldown = Math.max(1, Math.ceil((COOLDOWN_MS - transcurrido) / (1000 * 60 * 60)));
            }
        }

        resultado.push({
            id: exp.id,
            postulacionId: post.id,
            puestoFuncion: exp.puestoFuncion,
            tipo: exp.tipo,
            fechaInicio: exp.fechaInicio,
            fechaFin: exp.fechaFin,
            esActual: exp.esActual,
            estatusConfirmacion: estatusFinal,
            estaEnCurso,
            esRechazada,
            esConfirmada: ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"].includes(estatusFinal),
            contadorRecordatorios: exp.contadorRecordatorios,
            habilidades: exp.habilidades,
            competenciasAcreditadas: exp.competenciasAcreditadas,
            ratingEmpresa: exp.ratingEmpresa,
            comentarioEmpresa: exp.comentarioEmpresa,
            recordatorioEnviadoAt: exp.recordatorioEnviadoAt,
            acreditadaAt: exp.acreditadaAt,
            compartidaEnMuro: exp.compartidaEnMuro,
            puedeRecordar,
            horasRestantesCooldown,
            empresa: empresaEnHistorial(exp.empresa ?? post.vacante.empresa),
            vacante: {
                id: post.vacante.id,
                titulo: post.vacante.titulo,
                tipo_contrato: post.vacante.tipo_contrato,
                modalidad: post.vacante.modalidad,
                habilidades_req: post.vacante.habilidades_req
            }
        });
    }

    return resultado;
}

/**
 * El estudiante envía un recordatorio ("ping") a la empresa para que acredite su estadía.
 * Aplica cooldown estricto de 48 horas e incrementa contadorRecordatorios.
 */
export async function recordarAcreditacionEmpresaAction(input: { experienciaId: number }) {
    if (!estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo estudiantes autenticados pueden enviar recordatorios." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: {
            empresa: {
                include: {
                    usuario: true
                }
            },
            estudiante: true
        }
    });

    if (!exp || exp.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Registro de experiencia no encontrado." };
    }

    const estatusFinales = ["CONFIRMADA_EMPRESA", "CONFIRMADA_INSTITUCION", "ACREDITACION_AUTOMATICA"];
    if (estatusFinales.includes(exp.estatusConfirmacion)) {
        return { success: false, error: "Esta estadía ya cuenta con acreditación oficial." };
    }

    if (exp.estatusConfirmacion === "RECHAZADA_EMPRESA") {
        return { success: false, error: "La empresa ha concluido este registro sin otorgar acreditación." };
    }

    if (!exp.empresaId || !exp.empresa) {
        return { success: false, error: "Esta experiencia no está vinculada a una empresa registrada en Joby." };
    }

    const ahora = Date.now();
    const DIAS_MINIMOS_ESTADIA_MS = 30 * 24 * 60 * 60 * 1000;
    const fechaFinReal = exp.fechaFin ? new Date(exp.fechaFin).getTime() : null;
    const fechaInicioMs = new Date(exp.fechaInicio).getTime();
    const tiempoTranscurrido = ahora - fechaInicioMs;

    if ((fechaFinReal !== null && fechaFinReal > ahora) || (fechaFinReal === null && tiempoTranscurrido < DIAS_MINIMOS_ESTADIA_MS)) {
        return {
            success: false,
            error: "Tu estadía aún se encuentra en periodo activo. Podrás enviar un recordatorio formal cuando concluyan tus actividades."
        };
    }

    const COOLDOWN_MS = 48 * 60 * 60 * 1000;

    if (exp.recordatorioEnviadoAt) {
        const transcurrido = ahora - new Date(exp.recordatorioEnviadoAt).getTime();
        if (transcurrido < COOLDOWN_MS) {
            const horasRestantes = Math.max(1, Math.ceil((COOLDOWN_MS - transcurrido) / (1000 * 60 * 60)));
            return {
                success: false,
                error: `Ya enviaste un recordatorio recientemente. Podrás enviar el siguiente en ${horasRestantes} hora(s).`
            };
        }
    }

    const nuevoContador = (exp.contadorRecordatorios || 0) + 1;
    const nombreEstudiante = `${exp.estudiante.nombre} ${exp.estudiante.apellidoPaterno}`.trim();

    // Notificación in-app a la empresa; sin correo (RN-NOT-03, PM 2026-11-22)
    if (exp.empresa.usuario?.id) {
        await prisma.notificacion.create({
            data: {
                usuarioId: exp.empresa.usuario.id,
                titulo: "Recordatorio de Acreditación de Estadía 🔔",
                mensaje: `${nombreEstudiante} te recuerda acreditar su estadía en '${exp.puestoFuncion}'. Puedes otorgar su insignia con un clic en tu panel.`,
                enlace: "/empresa/experiencias",
                tipo: "GENERAL"
            }
        });
    }

    // Actualizar timestamp, contador y estatus
    await prisma.experienciaEstudiante.update({
        where: { id: exp.id },
        data: {
            recordatorioEnviadoAt: new Date(),
            contadorRecordatorios: nuevoContador,
            estatusConfirmacion: "SOLICITADA_EMPRESA"
        }
    });

    revalidatePath("/perfil");
    revalidatePath("/empresa/experiencias");

    return {
        success: true,
        mensaje: `Recordatorio (${nuevoContador}/3) enviado exitosamente a ${exp.empresa.nombre_comercial}.`
    };
}

export interface OtorgarInsigniaInput {
    experienciaId: number;
    competencias: string[];
    rating?: number;
    comentario?: string;
}

/**
 * La empresa emite la insignia oficial en un proceso ágil (5 segundos):
 * - Selecciona competencias demostradas (prellenadas de la vacante + blandas)
 * - Calificación opcional (1 a 5 estrellas)
 * - Comentario breve opcional de 1 línea
 */
export async function otorgarInsigniaEmpresaAction(input: OtorgarInsigniaInput) {
    if (!estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.empresa || usuario.empresa.estatus_verificacion !== "APROBADA") {
        return { success: false, error: "Solo empresas aprobadas pueden otorgar insignias oficiales." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: {
            estudiante: {
                include: {
                    usuario: true
                }
            },
            empresa: true
        }
    });

    if (!exp || exp.empresaId !== usuario.empresa.id) {
        return { success: false, error: "El registro de experiencia no corresponde a su empresa." };
    }

    // Limpiar competencias seleccionadas
    const competenciasLimpias = (input.competencias || [])
        .map(c => c.trim())
        .filter(c => c.length > 0);

    if (competenciasLimpias.length === 0) {
        return { success: false, error: "Debes seleccionar al menos una competencia acreditada." };
    }

    let ratingValido: number | null = null;
    if (input.rating !== undefined && input.rating !== null) {
        const r = Math.round(input.rating);
        if (r >= 1 && r <= 5) {
            ratingValido = r;
        }
    }

    const comentarioLimpio = (input.comentario || "").trim().slice(0, 300) || null;
    const perfilEmpresa = await obtenerOCrearPerfilComunidad(usuario);

    await prisma.$transaction(async (tx) => {
        // 1. Actualizar la experiencia con la insignia otorgada
        await tx.experienciaEstudiante.update({
            where: { id: exp.id },
            data: {
                estatusConfirmacion: "CONFIRMADA_EMPRESA",
                competenciasAcreditadas: competenciasLimpias,
                ratingEmpresa: ratingValido,
                comentarioEmpresa: comentarioLimpio,
                acreditadaAt: new Date()
            }
        });

        // 2. Registrar en la bitácora inmutable de confirmaciones
        await tx.confirmacionExperiencia.create({
            data: {
                experienciaId: exp.id,
                tipoConfirmador: "EMPRESA",
                confirmadorPerfilId: perfilEmpresa?.perfil.id || null,
                confirmadorUsuarioId: usuario.id,
                resultado: "CONFIRMADA_EMPRESA",
                motivo: comentarioLimpio || "Insignia oficial otorgada por la empresa.",
                versionConfirmada: exp.version
            }
        });

        // 3. Notificación in-app al estudiante; sin correo (RN-NOT-03, PM 2026-11-22)
        if (exp.estudiante.usuario?.id) {
            await tx.notificacion.create({
                data: {
                    usuarioId: exp.estudiante.usuario.id,
                    titulo: "¡Insignia Oficial Otorgada! 🛡️",
                    mensaje: `¡Felicidades! ${usuario.empresa!.nombre_comercial} ha acreditado tu estadía en '${exp.puestoFuncion}' y te ha otorgado su insignia verificada.`,
                    enlace: "/perfil",
                    tipo: "GENERAL"
                }
            });
        }
    });

    revalidatePath("/perfil");
    revalidatePath("/empresa/experiencias");

    // RN-GEN-05: la empresa no ve el nombre de un estudiante que ya no se muestra.
    const nombreParaEmpresa = estudianteVisible(exp.estudiante)
        ? `${exp.estudiante.nombre} ${exp.estudiante.apellidoPaterno}`
        : USUARIO_NO_DISPONIBLE;

    return {
        success: true,
        mensaje: `Insignia oficial otorgada con éxito a ${nombreParaEmpresa}.`
    };
}

