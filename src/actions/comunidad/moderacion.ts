"use server";

import { logger } from "@/lib/logger";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { obtenerOCrearPerfilComunidad } from "./helpers";
import { revisarLimiteFrecuencia } from "@/lib/comunidad/limiteFrecuencia";
import { Prisma, TipoReporte, TipoDestinoReporte, AccionModeracion, EstatusReporte } from "@prisma/client";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import { ACCION_REPORTE_RESUELTO, ACTOR_ADMIN, OBJETIVO_REPORTE, registrarEnBitacora } from "@/lib/cuentas/bitacora";

const crearReporteSchema = z.object({
    tipoDestino: z.nativeEnum(TipoDestinoReporte),
    targetId: z.number().int().positive(),
    tipo: z.enum([
        "SPAM",
        "ACOSO",
        "SUPLANTACION",
        "FRAUDE_O_COBRO",
        "CONTENIDO_INAPROPIADO",
        "EXPOSICION_DATOS",
        "OTRO"
    ]),
    motivo: z.string().max(1000).optional().nullable(),
});

/** La misma persona ya tiene un reporte de eso esperando al admin: no se guarda otro. */
const AVISO_REPORTE_REPETIDO = "Ya reportaste esto y está en revisión. No hace falta enviarlo otra vez.";

const ESTATUS_EN_REVISION: EstatusReporte[] = ["PENDIENTE", "EN_REVISION"];

/**
 * HZ-69: la clave la arma el servidor (antes la mandaba la pantalla con la hora, y se podía reportar lo mismo muchas
 * veces). Cada persona tiene a lo más un reporte en revisión por cosa; si el admin ya lo resolvió, puede volver a
 * reportarla y el nuevo lleva el siguiente número.
 */
function prefijoReporte(tipoDestino: TipoDestinoReporte, targetId: number, usuarioId: number): string {
    return `reporte:${tipoDestino}:${targetId}:${usuarioId}:`;
}

/**
 * Verifica de forma ligera si existe una sesión activa para reportar.
 */
export async function verificarSesionModeracionAction() {
    const usuario = await getUsuarioAutenticado({ exigirVerificado: false });
    return { autenticado: !!usuario };
}

/**
 * Registra una denuncia capturando evidencia inmutable en el servidor (R03, R04, R05).
 */
export async function crearReporteAction(input: {
    tipoDestino: TipoDestinoReporte;
    targetId: number;
    tipo: TipoReporte;
    motivo?: string | null;
}) {
    // DEC-085 y PM 2026-11-24: lo que no se muestra no se reporta. Los testimonios dependen de su interruptor y todo lo
    // demás (publicaciones, comentarios y perfiles) de la comunidad. Se revisa antes de tocar la base; la moderación de
    // lo ya reportado sigue igual.
    const interruptorDelReporte = input?.tipoDestino === "TESTIMONIO_EMPRESA" ? "testimonios" : "comunidad";
    if (!estaEncendido(interruptorDelReporte)) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "Debes iniciar sesión para reportar un contenido o cuenta." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Perfil social no disponible." };
        }

        const parsed = crearReporteSchema.safeParse(input);
        if (!parsed.success) {
            return { error: "Datos del reporte inválidos: " + parsed.error.issues[0]?.message };
        }

        const denunciantePerfilId = resolved.perfil.id;
        const denuncianteUsuarioId = usuario.id;
        const prefijo = prefijoReporte(parsed.data.tipoDestino, parsed.data.targetId, usuario.id);
        const anteriores = await prisma.reporte.findMany({
            where: { claveDeduplicacion: { startsWith: prefijo } }, select: { estatus: true },
        });
        if (anteriores.some((anterior) => ESTATUS_EN_REVISION.includes(anterior.estatus))) {
            return { success: true, mensaje: AVISO_REPORTE_REPETIDO };
        }
        // Dos envíos a la vez arman la misma clave y el índice único deja pasar solo uno
        const claveDeduplicacion = `${prefijo}${anteriores.length + 1}`;

        const limite = await revisarLimiteFrecuencia(usuario.id, "reporte");
        if (!limite.permitido) {
            return { error: `Enviaste muchos reportes seguidos. Intenta en ${limite.reintentarEnSegundos}s.` };
        }

        let contenidoTexto = "";
        let metadatosSnapshot: import("@prisma/client").Prisma.InputJsonValue = {};
        let publicacionId: number | null = null;
        let perfilReportadoId: number | null = null;
        let comentarioId: number | null = null;
        let testimonioId: number | null = null;
        let publicacionGrupoId: number | null = null;

        // Captura de evidencia en el servidor según el destino discriminado
        if (parsed.data.tipoDestino === "PUBLICACION") {
            const pub = await prisma.publicacion.findUnique({
                where: { id: parsed.data.targetId },
                include: {
                    empresa: true,
                    vacante: true,
                    autorPerfil: {
                        include: {
                            estudiante: true
                        }
                    }
                }
            });

            if (!pub) {
                return { error: "La publicación reportada no existe o ya no está disponible." };
            }

            publicacionId = pub.id;
            contenidoTexto = pub.contenido;
            metadatosSnapshot = {
                version: pub.version,
                fechaCreacion: pub.createdAt,
                empresaId: pub.empresaId,
                empresaNombre: pub.empresa?.nombre_comercial || null,
                autorNombre: pub.empresa?.nombre_comercial ||
                    (pub.autorPerfil?.estudiante ? `${pub.autorPerfil.estudiante.nombre} ${pub.autorPerfil.estudiante.apellidoPaterno}` : "Autor"),
                vacanteId: pub.vacanteId,
                vacanteTitulo: pub.vacante?.titulo || null,
            };
        } else if (parsed.data.tipoDestino === "PERFIL_EMPRESA") {
            const perfil = await prisma.perfilComunidad.findUnique({
                where: { id: parsed.data.targetId },
                include: { empresa: true }
            });

            if (!perfil || !perfil.empresa) {
                return { error: "El perfil de empresa reportado no existe." };
            }

            perfilReportadoId = perfil.id;
            contenidoTexto = `Empresa: ${perfil.empresa.nombre_comercial}. Descripción: ${perfil.empresa.descripcion || "Sin descripción"}`;
            metadatosSnapshot = {
                empresaId: perfil.empresa.id,
                nombreComercial: perfil.empresa.nombre_comercial,
                estatusVerificacion: perfil.empresa.estatus_verificacion,
            };
        } else if (parsed.data.tipoDestino === "PERFIL_ESTUDIANTE") {
            const perfil = await prisma.perfilComunidad.findUnique({
                where: { id: parsed.data.targetId },
                include: { estudiante: { include: { carrera: true, universidad: true } } }
            });

            if (!perfil || !perfil.estudiante) {
                return { error: "El perfil de estudiante reportado no existe." };
            }

            perfilReportadoId = perfil.id;
            // No se exponen datos sensibles (matrícula, teléfono, CV) en la evidencia de moderación
            contenidoTexto = `Estudiante: ${perfil.estudiante.nombre} ${perfil.estudiante.apellidoPaterno}. Carrera: ${perfil.estudiante.carrera.nombre}`;
            metadatosSnapshot = {
                estudianteId: perfil.estudiante.id,
                carrera: perfil.estudiante.carrera.nombre,
                universidad: perfil.estudiante.universidad.siglas,
            };
        } else if (parsed.data.tipoDestino === "COMENTARIO") {
            const com = await prisma.comentarioPublicacion.findUnique({
                where: { id: parsed.data.targetId },
                include: {
                    autorPerfil: {
                        include: {
                            estudiante: true,
                            empresa: true
                        }
                    }
                }
            });

            if (!com) {
                return { error: "El comentario reportado no existe o ya no está disponible." };
            }

            comentarioId = com.id;
            contenidoTexto = com.contenido;
            metadatosSnapshot = {
                comentarioId: com.id,
                publicacionId: com.publicacionId,
                fechaCreacion: com.createdAt,
                autorPerfilId: com.autorPerfilId,
            };
        } else if (parsed.data.tipoDestino === "TESTIMONIO_EMPRESA") {
            const test = await prisma.testimonioEmpresa.findUnique({
                where: { id: parsed.data.targetId }
            });

            if (!test) {
                return { error: "El testimonio reportado no existe o ya no está disponible." };
            }

            testimonioId = test.id;
            contenidoTexto = test.comentario || (test.tagsSeleccionados?.length ? `Tags: ${test.tagsSeleccionados.join(", ")}` : "Evaluación de estadía");
            metadatosSnapshot = {
                testimonioId: test.id,
                empresaId: test.empresaId,
                calidadAprendizaje: test.calidadAprendizaje,
            };
        } else if (parsed.data.tipoDestino === "GRUPO_PUBLICACION") {
            const pubG = await prisma.publicacionGrupoCarrera.findUnique({
                where: { id: parsed.data.targetId }
            });

            if (!pubG) {
                return { error: "La publicación de grupo reportada no existe o ya no está disponible." };
            }

            publicacionGrupoId = pubG.id;
            contenidoTexto = pubG.contenido;
            metadatosSnapshot = {
                publicacionGrupoId: pubG.id,
                grupoId: pubG.grupoId,
                categoria: pubG.categoria,
            };
        }

        // Crear Reporte con Evidencia inmutable dentro de una transacción
        await prisma.$transaction(async (tx) => {
            const nuevoReporte = await tx.reporte.create({
                data: {
                    tipoDestino: parsed.data.tipoDestino,
                    publicacionId,
                    perfilReportadoId,
                    comentarioId,
                    testimonioId,
                    publicacionGrupoId,
                    denunciantePerfilId,
                    denuncianteUsuarioId,
                    tipo: parsed.data.tipo,
                    motivoExplicacion: parsed.data.motivo?.trim() || null,
                    claveDeduplicacion,
                    estatus: "PENDIENTE",
                }
            });

            await tx.reporteEvidencia.create({
                data: {
                    reporteId: nuevoReporte.id,
                    contenidoTexto,
                    metadatosSnapshot,
                }
            });
        });

        return {
            success: true,
            mensaje: "Reporte recibido correctamente. Nuestro equipo lo revisará a la brevedad."
        };
    } catch (error: unknown) {
        // Dos envíos a la vez de la misma persona: el segundo choca con la clave del primero
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            return { success: true, mensaje: AVISO_REPORTE_REPETIDO };
        }
        logger.error("Error al crear reporte:", error);
        return { error: "Ocurrió un error al procesar el reporte." };
    }
}

/**
 * Consulta la cola de casos de moderación (solo administradores).
 */
export async function obtenerReportesAdminAction(filtro?: {
    estatus?: EstatusReporte;
    tipoDestino?: TipoDestinoReporte;
}) {
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ADMIN"], exigirVerificado: false });
        if (!usuario || !usuario.admin) {
            return { error: "Acceso denegado. Se requieren permisos de administrador." };
        }
        if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.moderacion.ver")) {
            return { error: "No tienes permisos para revisar moderación." };
        }

        const reportes = await prisma.reporte.findMany({
            where: {
                estatus: filtro?.estatus,
                tipoDestino: filtro?.tipoDestino,
            },
            orderBy: { createdAt: "desc" },
            include: {
                evidencia: true,
                // HZ-36 (KAN-47): del admin solo su nombre; su teléfono y lo demás no llegan al navegador
                eventos: {
                    include: { admin: { select: { nombre: true, apellidoPaterno: true } } },
                    orderBy: { createdAt: "desc" }
                },
                publicacion: {
                    select: { id: true, activa: true, ocultaPorModeracion: true }
                }
            }
        });

        return {
            success: true,
            reportes
        };
    } catch (error: unknown) {
        logger.error("Error al obtener reportes para admin:", error);
        return { error: "Error al cargar la bandeja de moderación." };
    }
}

/**
 * Resuelve un reporte aplicando la medida motivada y registrando auditoría en ReporteEvento.
 */
export async function resolverReporteAction(input: {
    reporteId: number;
    accion: AccionModeracion;
    motivo: string;
}) {
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ADMIN"], exigirVerificado: false });
        if (!usuario || !usuario.admin) {
            return { error: "Acceso denegado. Se requieren permisos de administrador." };
        }
        const admin = usuario.admin;
        if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: admin.esSuperAdmin }, "admin.moderacion.resolver")) {
            return { error: "No tienes permisos para resolver reportes." };
        }

        const { reporteId, accion, motivo } = input;
        if (!motivo || motivo.trim().length < 5) {
            return { error: "Se requiere un motivo explicativo de al menos 5 caracteres." };
        }

        const reporte = await prisma.reporte.findUnique({
            where: { id: reporteId },
            include: { publicacion: true }
        });

        if (!reporte) {
            return { error: "El reporte no fue encontrado." };
        }

        const nuevoEstatus: EstatusReporte = accion === "DESCARTE"
            ? "DESCARTADO"
            : "RESUELTO_SANCIONADO";

        await prisma.$transaction(async (tx) => {
            // Actualizar estatus del reporte
            await tx.reporte.update({
                where: { id: reporteId },
                data: { estatus: nuevoEstatus }
            });

            // Registrar bitácora de resolución auditada
            await tx.reporteEvento.create({
                data: {
                    reporteId,
                    adminId: admin.id,
                    accion,
                    estadoAnterior: reporte.estatus,
                    estadoNuevo: nuevoEstatus,
                    motivoResolucion: motivo.trim(),
                }
            });
            // RN-ADM-07 (DEC-050): también en la bitácora de la escuela; el detalle sigue en ReporteEvento
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: admin.id }, accion: ACCION_REPORTE_RESUELTO,
                objetivoTipo: OBJETIVO_REPORTE, objetivoId: reporteId, motivo: motivo.trim(),
                antes: { estatus: reporte.estatus }, despues: { estatus: nuevoEstatus, medida: accion },
            });

            // Aplicar efecto sobre el contenido reportado
            if (accion === "OCULTAR_CONTENIDO") {
                if (reporte.publicacionId) {
                    await tx.publicacion.update({
                        where: { id: reporte.publicacionId },
                        data: { ocultaPorModeracion: true }
                    });
                } else if (reporte.comentarioId) {
                    await tx.comentarioPublicacion.update({
                        where: { id: reporte.comentarioId },
                        data: { ocultoPorModeracion: true }
                    });
                }
            }
        });

        revalidatePath("/admin/moderacion");
        revalidatePath("/comunidad");

        return {
            success: true,
            mensaje: `Reporte resuelto con acción: ${accion}.`
        };
    } catch (error: unknown) {
        logger.error("Error al resolver reporte:", error);
        return { error: "Ocurrió un error al guardar la resolución del reporte." };
    }
}



