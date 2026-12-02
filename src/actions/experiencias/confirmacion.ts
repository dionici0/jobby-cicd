"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import type { EstadoCuenta } from "@prisma/client";
import {
    AVISO_CUENTA_NO_DISPONIBLE, SELECT_VISIBILIDAD_ESTUDIANTE, USUARIO_NO_DISPONIBLE,
    empresaVisible, estudianteVisible,
} from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

// DEC-090: con las acreditaciones apagadas (RN-GEN-01), estas acciones se niegan sin tocar la base

/**
 * El estudiante envía una solicitud de confirmación a una empresa registrada en Joby.
 */
export async function solicitarConfirmacionEmpresaAction(input: {
    experienciaId: number;
    mensajeOpcional?: string;
    archivoEvidenciaUrl?: string;
}) {
    if (!estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden solicitar confirmación de sus prácticas." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: { empresa: { include: { usuario: { select: { estadoCuenta: true } } } } }
    });

    if (!exp || exp.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Experiencia no encontrada." };
    }

    if (!exp.empresaId || !exp.empresa) {
        return {
            success: false,
            error: "Esta experiencia pertenece a una empresa externa sin cuenta registrada en Joby, por lo que no puede recibir confirmación automatizada."
        };
    }

    if (exp.empresa.estatus_verificacion !== "APROBADA") {
        return {
            success: false,
            error: "La empresa aún no se encuentra aprobada institucionalmente para emitir confirmaciones."
        };
    }

    // RN-GEN-05: no se escribe a una empresa que ya no se muestra.
    if (!empresaVisible(exp.empresa)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // Verificar bloqueos entre estudiante y empresa
    const perfilEstudiante = await obtenerOCrearPerfilComunidad(usuario);
    const perfilEmpresa = await prisma.perfilComunidad.findUnique({ where: { empresaId: exp.empresaId } });

    if (perfilEstudiante && perfilEmpresa) {
        const bloqueado = await existeBloqueoBilateral(perfilEstudiante.perfil.id, perfilEmpresa.id);
        if (bloqueado) {
            return { success: false, error: "No es posible enviar la solicitud debido a restricciones de privacidad." };
        }
    }

    await prisma.experienciaEstudiante.update({
        where: { id: exp.id },
        data: {
            estatusConfirmacion: "SOLICITADA_EMPRESA",
            archivoEvidenciaUrl: input.archivoEvidenciaUrl || exp.archivoEvidenciaUrl
        }
    });

    revalidatePath("/perfil");
    return {
        success: true,
        mensaje: `Solicitud de confirmación enviada exitosamente a ${exp.empresa.nombre_comercial}.`
    };
}

/**
 * Representante de la empresa responde a la solicitud de confirmación.
 * Puede CONFIRMAR (otorgando insignia), SOLICITAR_CORRECCION o RECHAZAR con motivo.
 */
export async function responderConfirmacionEmpresaAction(input: {
    experienciaId: number;
    decision: "CONFIRMAR" | "SOLICITAR_CORRECCION" | "RECHAZAR";
    motivo?: string;
}) {
    if (!estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.empresa || usuario.empresa.estatus_verificacion !== "APROBADA") {
        return { success: false, error: "Solo empresas aprobadas pueden emitir o responder confirmaciones." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId },
        include: { estudiante: true }
    });

    if (!exp || exp.empresaId !== usuario.empresa.id) {
        return { success: false, error: "La solicitud de experiencia no está dirigida a su empresa." };
    }

    if (exp.estatusConfirmacion !== "SOLICITADA_EMPRESA" && exp.estatusConfirmacion !== "CORRECCION_SOLICITADA") {
        return { success: false, error: `La solicitud se encuentra en estatus '${exp.estatusConfirmacion}' y no admite esta respuesta.` };
    }

    const motivoLimpio = (input.motivo || "").trim();
    if (input.decision !== "CONFIRMAR" && motivoLimpio.length < 5) {
        return { success: false, error: "Debe ingresar una justificación o motivo de al menos 5 caracteres." };
    }

    let nuevoEstatus: "CONFIRMADA_EMPRESA" | "CORRECCION_SOLICITADA" | "RECHAZADA_EMPRESA";
    if (input.decision === "CONFIRMAR") {
        nuevoEstatus = "CONFIRMADA_EMPRESA";
    } else if (input.decision === "SOLICITAR_CORRECCION") {
        nuevoEstatus = "CORRECCION_SOLICITADA";
    } else {
        nuevoEstatus = "RECHAZADA_EMPRESA";
    }

    const perfilEmpresa = await obtenerOCrearPerfilComunidad(usuario);

    await prisma.$transaction(async (tx) => {
        // 1. Actualizar estatus de la experiencia
        await tx.experienciaEstudiante.update({
            where: { id: exp.id },
            data: {
                estatusConfirmacion: nuevoEstatus
            }
        });

        // 2. Registrar bitácora inmutable de confirmación
        await tx.confirmacionExperiencia.create({
            data: {
                experienciaId: exp.id,
                tipoConfirmador: "EMPRESA",
                confirmadorPerfilId: perfilEmpresa?.perfil.id || null,
                confirmadorUsuarioId: usuario.id,
                resultado: nuevoEstatus,
                motivo: motivoLimpio || null,
                versionConfirmada: exp.version
            }
        });
    });

    revalidatePath("/perfil");
    revalidatePath("/empresa/experiencias");

    const textosRespuesta = {
        CONFIRMAR: "Experiencia confirmada exitosamente. Se ha otorgado la insignia 'Participación confirmada por la empresa'.",
        SOLICITAR_CORRECCION: "Se ha solicitado una corrección al estudiante con el motivo indicado.",
        RECHAZAR: "Solicitud rechazada con el motivo registrado."
    };

    return {
        success: true,
        estatus: nuevoEstatus,
        mensaje: textosRespuesta[input.decision]
    };
}

/**
 * Rol institucional (ADMIN / Vinculación UTCH) otorga la insignia oficial
 * "Práctica concluida validada por la institución".
 */
export async function validarExperienciaInstitucionalAction(input: {
    experienciaId: number;
    motivoResolucion?: string;
}) {
    if (!estaEncendido("acreditaciones")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ADMIN"], exigirVerificado: false });
    if (!usuario || !usuario.admin) {
        return { success: false, error: "Acceso denegado. Se requiere rol de administración o vinculación institucional." };
    }

    const exp = await prisma.experienciaEstudiante.findUnique({
        where: { id: input.experienciaId }
    });

    if (!exp) {
        return { success: false, error: "Experiencia no encontrada." };
    }

    await prisma.$transaction(async (tx) => {
        await tx.experienciaEstudiante.update({
            where: { id: exp.id },
            data: {
                estatusConfirmacion: "CONFIRMADA_INSTITUCION"
            }
        });

        await tx.confirmacionExperiencia.create({
            data: {
                experienciaId: exp.id,
                tipoConfirmador: "INSTITUCION_ADMIN",
                confirmadorPerfilId: null,
                confirmadorUsuarioId: usuario.id,
                resultado: "CONFIRMADA_INSTITUCION",
                motivo: (input.motivoResolucion || "Validación académica institucional por UT Chetumal").trim(),
                versionConfirmada: exp.version
            }
        });
    });

    revalidatePath("/perfil");
    revalidatePath("/admin");

    return {
        success: true,
        mensaje: "Insignia oficial 'Práctica concluida validada por la institución' otorgada con éxito."
    };
}

/**
 * Consulta la lista de experiencias vinculadas a la empresa para su revisión y confirmación. Solo lee:
 * desde KAN-41 (DEC-065, HZ-61) ya no crea una experiencia por cada candidato seleccionado; la experiencia la
 * crea el estudiante y pide la confirmación.
 */
export async function obtenerSolicitudesValidacionEmpresaAction() {
    if (!estaEncendido("acreditaciones")) return { pendientes: [], confirmadas: [], historial: [] };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.empresa || usuario.empresa.estatus_verificacion !== "APROBADA") {
        return { pendientes: [], confirmadas: [], historial: [] };
    }

    // Las experiencias vinculadas a la empresa, con sus datos enriquecidos
    const experienciasLeidas = await prisma.experienciaEstudiante.findMany({
        where: { empresaId: usuario.empresa.id },
        include: {
            estudiante: {
                select: {
                    id: true,
                    nombre: true,
                    apellidoPaterno: true,
                    apellidoMaterno: true,
                    matricula: true,
                    foto_perfil_url: true,
                    carrera: { select: { nombre: true } },
                    ...SELECT_VISIBILIDAD_ESTUDIANTE
                }
            },
            // Solo la vacante: la copia del perfil de la postulación no sale de aquí.
            postulacion: {
                select: {
                    vacante: {
                        select: {
                            id: true,
                            titulo: true,
                            tipo_contrato: true,
                            modalidad: true,
                            habilidades_req: true
                        }
                    }
                }
            },
            confirmaciones: {
                orderBy: { createdAt: "desc" }
            }
        },
        orderBy: { updatedAt: "desc" }
    });

    const experiencias = experienciasLeidas.map(({ estudiante, ...experiencia }) => ({
        ...experiencia,
        // RN-GEN-05: de un estudiante que ya no se muestra tampoco se abre su evidencia
        archivoEvidenciaUrl: estudianteVisible(estudiante) ? experiencia.archivoEvidenciaUrl : null,
        estudiante: estudianteParaEmpresa(estudiante),
    }));

    const pendientes = experiencias.filter(
        e => e.estatusConfirmacion === "SOLICITADA_EMPRESA" ||
             e.estatusConfirmacion === "CORRECCION_SOLICITADA" ||
             (e.postulacionId !== null && e.estatusConfirmacion === "DECLARADA")
    );
    const confirmadas = experiencias.filter(
        e => e.estatusConfirmacion === "CONFIRMADA_EMPRESA" || e.estatusConfirmacion === "CONFIRMADA_INSTITUCION"
    );

    return {
        pendientes,
        confirmadas,
        historial: experiencias
    };
}

interface EstudianteLeidoParaEmpresa {
    id: number;
    nombre: string;
    apellidoPaterno: string;
    apellidoMaterno: string | null;
    matricula: string;
    foto_perfil_url: string | null;
    carrera: { nombre: string } | null;
    usuario: { estadoCuenta: EstadoCuenta } | null;
}

/** RN-GEN-05: un estudiante que ya no se muestra queda como "Usuario no disponible", sin foto ni matrícula. */
function estudianteParaEmpresa(estudiante: EstudianteLeidoParaEmpresa) {
    if (estudianteVisible(estudiante)) {
        const { id, nombre, apellidoPaterno, apellidoMaterno, matricula, foto_perfil_url, carrera } = estudiante;
        return { id, nombre, apellidoPaterno, apellidoMaterno, matricula, foto_perfil_url, carrera };
    }
    return {
        id: estudiante.id, nombre: USUARIO_NO_DISPONIBLE, apellidoPaterno: "", apellidoMaterno: null,
        matricula: "", foto_perfil_url: null, carrera: null,
    };
}
