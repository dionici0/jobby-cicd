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
import { ESTATUS_EN_REVISION, MEDIDAS_VIGENTES, RESULTADO_MEDIDA, RESULTADO_YA_SUSPENDIDA, medidasParaReporte } from "@/lib/comunidad/medidasModeracion";
import { autorDelReporte, INCLUDE_AUTOR_REPORTE } from "@/lib/comunidad/autorReporte";
import { aCasosModeracion, INCLUDE_CASO_MODERACION } from "@/lib/comunidad/casosModeracion";
import { advertirAlAutor, avisarReporteALosAdmins } from "@/lib/comunidad/avisosModeracion";
import { suspenderEmpresa } from "@/actions/adminEmpresas";
import { desactivarCuentaAction } from "@/actions/adminCuentas";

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

const AVISO_REPORTE_YA_RESUELTO = "Este reporte ya se resolvió. Recarga la página para ver la decisión.";

/** La suspensión se aplicó, pero otro admin cerró el reporte en ese momento: el reporte conserva su decisión. */
const AVISO_SUSPENDIDA_Y_YA_RESUELTO =
    "La cuenta se suspendió, pero otro admin ya había cerrado este reporte con otra decisión. Revisa su ficha.";

/** Otro admin resolvió el reporte entre la lectura y la escritura: se deshace todo. */
class ReporteYaResuelto extends Error {}

/** DEC-096: solo las medidas vigentes y un motivo que quede en la bitácora y, en una advertencia, le llegue al autor. */
const resolverSchema = z.object({
    reporteId: z.number().int().positive(),
    accion: z.enum(MEDIDAS_VIGENTES, { message: "Esa medida ya no está disponible." }),
    motivo: z.string().trim()
        .min(5, "Se requiere un motivo explicativo de al menos 5 caracteres.")
        .max(500, "El motivo no puede pasar de 500 caracteres."),
});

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

            // DEC-096 (RN-NOT-05): el reporte llega a la campana de los admins en la misma operación
            await avisarReporteALosAdmins(tx, nuevoReporte);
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
export async function obtenerReportesAdminAction() {
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ADMIN"], exigirVerificado: false });
        if (!usuario || !usuario.admin) {
            return { error: "Acceso denegado. Se requieren permisos de administrador." };
        }
        if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.moderacion.ver")) {
            return { error: "No tienes permisos para revisar moderación." };
        }

        // Todos los reportes, sin filtro: los demás reportes de cada autor se cuentan sobre esta misma lista
        const reportes = await prisma.reporte.findMany({
            orderBy: { createdAt: "desc" },
            include: INCLUDE_CASO_MODERACION,
        });

        // DEC-096: cada caso dice quién es el autor, el estado de su cuenta y sus demás reportes
        return {
            success: true,
            reportes: aCasosModeracion(reportes),
        };
    } catch (error: unknown) {
        logger.error("Error al obtener reportes para admin:", error);
        return { error: "Error al cargar la bandeja de moderación." };
    }
}

/**
 * DEC-096: resuelve un reporte con una de las 4 medidas vigentes.
 * - Descartar: se cierra sin medida.
 * - Ocultar contenido: la publicación o el comentario dejan de verse.
 * - Enviar advertencia: aviso en la campana y correo al autor, con el motivo.
 * - Suspender cuenta: la misma acción del panel según el autor (`suspenderEmpresa` o `desactivarCuentaAction`), con sus
 *   permisos, su bitácora y su correo. Va primero: si falla, el reporte no cambia.
 * Todo queda en `ReporteEvento` y en la bitácora de la escuela (RN-ADM-07).
 */
export async function resolverReporteAction(input: {
    reporteId: number;
    accion: AccionModeracion;
    motivo: string;
}) {
    // Si la suspensión ya se aplicó y luego otro admin cierra el reporte, el aviso lo dice (no basta «ya se resolvió»)
    let suspensionAplicada = false;
    try {
        const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ADMIN"], exigirVerificado: false });
        if (!usuario || !usuario.admin) {
            return { error: "Acceso denegado. Se requieren permisos de administrador." };
        }
        const admin = usuario.admin;
        if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: admin.esSuperAdmin }, "admin.moderacion.resolver")) {
            return { error: "No tienes permisos para resolver reportes." };
        }

        const entrada = resolverSchema.safeParse(input);
        if (!entrada.success) {
            return { error: entrada.error.issues[0]?.message ?? "Datos inválidos." };
        }
        const { reporteId, accion, motivo } = entrada.data;

        const reporte = await prisma.reporte.findUnique({
            where: { id: reporteId },
            include: INCLUDE_AUTOR_REPORTE,
        });
        if (!reporte) {
            return { error: "El reporte no fue encontrado." };
        }
        if (!ESTATUS_EN_REVISION.includes(reporte.estatus)) {
            return { error: AVISO_REPORTE_YA_RESUELTO };
        }
        const autor = autorDelReporte(reporte);
        if (!medidasParaReporte(reporte.tipoDestino, autor?.tipo ?? null).includes(accion)) {
            return { error: "Esa medida no aplica a este reporte." };
        }

        // Una cuenta ya suspendida o desactivada no se vuelve a suspender: solo se registra la medida en el reporte
        const yaSuspendida = autor?.estado === "SUSPENDIDA" || autor?.estado === "DESACTIVADA";
        if (accion === "SUSPENDER_PERFIL" && autor && !yaSuspendida) {
            const cuenta = autor.tipo === "EMPRESA" && autor.empresaId !== null
                ? await suspenderEmpresa(autor.empresaId, motivo)
                : await desactivarCuentaAction(autor.usuarioId, motivo);
            if ("error" in cuenta) return { error: cuenta.error };
            suspensionAplicada = true;
        }

        const nuevoEstatus: EstatusReporte = accion === "DESCARTE" ? "DESCARTADO" : "RESUELTO_SANCIONADO";
        await prisma.$transaction(async (tx) => {
            const cambio = await tx.reporte.updateMany({
                where: { id: reporteId, estatus: { in: [...ESTATUS_EN_REVISION] } },
                data: { estatus: nuevoEstatus },
            });
            if (cambio.count !== 1) throw new ReporteYaResuelto();

            await tx.reporteEvento.create({
                data: {
                    reporteId,
                    adminId: admin.id,
                    accion,
                    estadoAnterior: reporte.estatus,
                    estadoNuevo: nuevoEstatus,
                    motivoResolucion: motivo,
                }
            });
            // RN-ADM-07 (DEC-050): también en la bitácora de la escuela; el detalle sigue en ReporteEvento
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: admin.id }, accion: ACCION_REPORTE_RESUELTO,
                objetivoTipo: OBJETIVO_REPORTE, objetivoId: reporteId, motivo,
                antes: { estatus: reporte.estatus }, despues: { estatus: nuevoEstatus, medida: accion },
            });

            if (accion === "OCULTAR_CONTENIDO") {
                if (reporte.publicacionId) {
                    await tx.publicacion.update({ where: { id: reporte.publicacionId }, data: { ocultaPorModeracion: true } });
                } else if (reporte.comentarioId) {
                    await tx.comentarioPublicacion.update({ where: { id: reporte.comentarioId }, data: { ocultoPorModeracion: true } });
                }
            }
            if (accion === "ADVERTENCIA" && autor) {
                await advertirAlAutor(tx, autor, reporte, motivo);
            }
        });

        revalidatePath("/admin/moderacion");
        for (const muro of ["/comunidad", "/empresa/comunidad", "/m/comunidad"]) revalidatePath(muro);

        const mensaje = accion === "SUSPENDER_PERFIL" && yaSuspendida ? RESULTADO_YA_SUSPENDIDA : RESULTADO_MEDIDA[accion];
        return { success: true, mensaje };
    } catch (error: unknown) {
        if (error instanceof ReporteYaResuelto) {
            if (suspensionAplicada) logger.error("Suspensión aplicada en un reporte que otro admin ya había cerrado", error);
            return { error: suspensionAplicada ? AVISO_SUSPENDIDA_Y_YA_RESUELTO : AVISO_REPORTE_YA_RESUELTO };
        }
        logger.error("Error al resolver reporte:", error);
        return { error: "Ocurrió un error al guardar la resolución del reporte." };
    }
}
