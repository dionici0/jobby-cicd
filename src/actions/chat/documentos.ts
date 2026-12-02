"use server";

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { revalidatePath } from "next/cache";
import { detectarEsPdfPorBytes, detectarTipoImagenPorBytes } from "@/lib/fileSecurity";
import {
    AVISO_CUENTA_NO_DISPONIBLE,
    SELECT_VISIBILIDAD_EMPRESA,
    SELECT_VISIBILIDAD_ESTUDIANTE,
    USUARIO_NO_DISPONIBLE,
    perfilVisible,
    SELECT_VISIBILIDAD_PERFIL,
} from "@/lib/cuentas/visibilidad";
import { MAX_BYTES_ARCHIVO, ARCHIVO_MUY_GRANDE } from "@/lib/limitesSubida";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";

export interface SubirDocumentoInput {
    titulo: string;
    tipo: "CV" | "PORTAFOLIO" | "KARDEX" | "CONSTANCIA" | "CERTIFICACION" | "OTRO";
}

/**
 * Obtiene la lista de documentos subidos por el estudiante ("Mis Documentos").
 */
export async function obtenerMisDocumentosAction() {
    if (!estaEncendido("chat")) return [];
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return [];
    }

    const documentos = await prisma.documentoEstudiante.findMany({
        where: {
            estudianteId: usuario.estudiante.id,
            activo: true
        },
        include: {
            permisos: {
                where: { estatus: "ACTIVO" },
                include: {
                    beneficiario: {
                        include: {
                            estudiante: { select: SELECT_VISIBILIDAD_ESTUDIANTE },
                            empresa: {
                                select: {
                                    id: true,
                                    nombre_comercial: true,
                                    ...SELECT_VISIBILIDAD_EMPRESA
                                }
                            }
                        }
                    }
                }
            }
        },
        orderBy: { createdAt: "desc" }
    });

    // RN-GEN-05: quién tiene acceso al documento es historial; una cuenta que ya no se muestra
    // aparece como "Usuario no disponible" (el estudiante puede seguir revocándole el acceso).
    return documentos.map(documento => ({
        ...documento,
        permisos: documento.permisos.map(permiso => perfilVisible(permiso.beneficiario) ? permiso : {
            ...permiso,
            beneficiario: {
                id: permiso.beneficiario.id,
                disponible: false,
                estudiante: null,
                empresa: permiso.beneficiario.empresa ? { nombre_comercial: USUARIO_NO_DISPONIBLE } : null
            }
        })
    }));
}

/**
 * Sube un nuevo documento al repositorio personal del estudiante.
 */
export async function subirDocumentoEstudianteAction(formData: FormData) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden subir documentos a su biblioteca." };
    }

    const file = formData.get("archivo") as File | null;
    const titulo = (formData.get("titulo") as string || "").trim();
    const tipo = (formData.get("tipo") as any) || "OTRO";

    if (!file) {
        return { success: false, error: "No se proporcionó ningún archivo." };
    }

    if (!titulo || titulo.length < 3 || titulo.length > 100) {
        return { success: false, error: "El título del documento debe tener entre 3 y 100 caracteres." };
    }

    // Permitir PDFs, documentos de Word e imágenes de constancias/certificados
    const allowedTypes = [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "image/png",
        "image/jpeg"
    ];

    if (!allowedTypes.includes(file.type)) {
        return { success: false, error: "Formato no permitido. Solo se aceptan PDF, DOCX, PNG o JPG." };
    }

    // HZ-113: 4 MB, por el tope de 4.5 MB de Vercel por petición
    if (file.size > MAX_BYTES_ARCHIVO) {
        return { success: false, error: ARCHIVO_MUY_GRANDE };
    }

    try {
        const buffer = Buffer.from(await file.arrayBuffer());

        // Verificación de firmas binarias (Magic Bytes)
        if (file.type === "application/pdf") {
            if (!detectarEsPdfPorBytes(buffer)) {
                return { success: false, error: "El archivo no es un documento PDF válido." };
            }
        } else if (file.type.startsWith("image/")) {
            const tipoImagen = detectarTipoImagenPorBytes(buffer);
            if (!tipoImagen) {
                return { success: false, error: "El archivo no es una imagen válida (JPG o PNG)." };
            }
        }

        const base64String = buffer.toString("base64");
        const archivoUrl = `data:${file.type};base64,${base64String}`;

        const nuevoDoc = await prisma.documentoEstudiante.create({
            data: {
                estudianteId: usuario.estudiante.id,
                tipo: tipo,
                titulo: titulo,
                archivoUrl: archivoUrl,
                archivoNombre: file.name,
                archivoMime: file.type,
                archivoPesoBytes: file.size,
                activo: true
            }
        });

        revalidatePath("/perfil");
        revalidatePath("/mensajes");

        return {
            success: true,
            documento: nuevoDoc,
            mensaje: "Documento agregado a tu biblioteca exitosamente."
        };
    } catch (err) {
        console.error("Error al subir documento:", err);
        return { success: false, error: "Error al guardar el documento. Intente de nuevo." };
    }
}

/**
 * Desactiva (soft-delete) un documento de la biblioteca personal del estudiante.
 */
export async function eliminarDocumentoEstudianteAction(input: { documentoId: number }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "No autorizado." };
    }

    const doc = await prisma.documentoEstudiante.findUnique({
        where: { id: input.documentoId }
    });

    if (!doc || doc.estudianteId !== usuario.estudiante.id) {
        return { success: false, error: "Documento no encontrado o no tiene permisos sobre él." };
    }

    // Soft delete del documento y revocación en cascada de sus permisos de chat activos
    await prisma.$transaction(async (tx) => {
        await tx.documentoEstudiante.update({
            where: { id: doc.id },
            data: { activo: false }
        });

        await tx.permisoDocumento.updateMany({
            where: {
                documentoId: doc.id,
                estatus: "ACTIVO"
            },
            data: {
                estatus: "REVOCADO",
                revocadoAt: new Date()
            }
        });
    });

    revalidatePath("/perfil");
    revalidatePath("/mensajes");

    return { success: true, mensaje: "Documento eliminado de tu biblioteca y permisos revocados." };
}

/**
 * Comparte un documento de la biblioteca en una conversación activa.
 * Genera un registro PermisoDocumento granular y envía un mensaje que lo referencia.
 * IMPORTANTE: No toca snapshots de postulaciones previas.
 */
export async function compartirDocumentoEnChatAction(input: { documentoId: number; conversacionId: number }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario || !usuario.estudiante) {
        return { success: false, error: "Solo los estudiantes pueden compartir documentos desde su biblioteca." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "No se encontró el perfil de comunidad." };
    }

    // Verificar documento
    const doc = await prisma.documentoEstudiante.findUnique({
        where: { id: input.documentoId }
    });

    if (!doc || doc.estudianteId !== usuario.estudiante.id || !doc.activo) {
        return { success: false, error: "El documento no está disponible para compartir." };
    }

    // Verificar conversación
    const conversacion = await prisma.conversacion.findUnique({
        where: { id: input.conversacionId },
        include: { participantes: { include: { perfil: { select: SELECT_VISIBILIDAD_PERFIL } } } }
    });

    if (!conversacion || conversacion.estatus !== "ACTIVA") {
        return { success: false, error: "La conversación no existe o no se encuentra activa." };
    }

    const soyParticipante = conversacion.participantes.some(p => p.perfilId === perfilInfo.perfil.id);
    if (!soyParticipante) {
        return { success: false, error: "No participa en esta conversación." };
    }

    const contraparte = conversacion.participantes.find(p => p.perfilId !== perfilInfo.perfil.id);
    if (!contraparte) {
        return { success: false, error: "No se identificó a la empresa participante." };
    }

    // RN-GEN-05: no se comparte nada con una cuenta que ya no se muestra.
    if (!perfilVisible(contraparte.perfil)) {
        return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // Verificar bloqueo
    const bloqueado = await existeBloqueoBilateral(perfilInfo.perfil.id, contraparte.perfilId);
    if (bloqueado) {
        return { success: false, error: "No es posible compartir documentos debido a un bloqueo de privacidad activo." };
    }

    // Vigencia inicial por defecto: 30 días
    const expiraAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const ahora = new Date();

    const claveIdempotencia = `doc-permiso-${doc.id}-conv-${conversacion.id}-${Date.now()}`;

    const resultado = await prisma.$transaction(async (tx) => {
        // 1. Crear el permiso explícito
        const nuevoPermiso = await tx.permisoDocumento.create({
            data: {
                documentoId: doc.id,
                conversacionId: conversacion.id,
                otorgadoPorPerfilId: perfilInfo.perfil.id,
                beneficiarioPerfilId: contraparte.perfilId,
                estatus: "ACTIVO",
                expiraAt: expiraAt
            }
        });

        // 2. Incrementar secuencia y publicar mensaje con el permiso adjunto
        const convActualizada = await tx.conversacion.update({
            where: { id: conversacion.id },
            data: {
                ultimaSecuencia: { increment: 1 },
                ultimoMensajeAt: ahora
            },
            select: { ultimaSecuencia: true }
        });

        const nuevaSecuencia = convActualizada.ultimaSecuencia;

        const mensaje = await tx.mensaje.create({
            data: {
                conversacionId: conversacion.id,
                emisorPerfilId: perfilInfo.perfil.id,
                emisorUsuarioId: usuario.id,
                secuencia: nuevaSecuencia,
                claveIdempotencia: claveIdempotencia,
                cuerpo: `📄 He compartido el documento: ${doc.titulo} (${doc.tipo})`,
                documentoPermisoId: nuevoPermiso.id
            }
        });

        await tx.participanteConversacion.update({
            where: {
                conversacionId_perfilId: {
                    conversacionId: conversacion.id,
                    perfilId: perfilInfo.perfil.id
                }
            },
            data: {
                ultimaLecturaSecuencia: nuevaSecuencia,
                ultimaLecturaAt: ahora
            }
        });

        return { permiso: nuevoPermiso, mensaje };
    });

    revalidatePath(`/mensajes/${conversacion.id}`);
    revalidatePath("/mensajes");

    return {
        success: true,
        permisoId: resultado.permiso.id,
        mensaje: "Documento compartido correctamente en la conversación."
    };
}

/**
 * Revoca un permiso de documento previamente otorgado.
 * Garantía de producto: Revocar este permiso NUNCA altera ni destruye el snapshot de una postulación.
 */
export async function revocarPermisoDocumentoAction(input: { permisoId: number }) {
    if (!estaEncendido("chat")) return { success: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { success: false, error: "No autorizado." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { success: false, error: "Perfil no encontrado." };
    }

    const permiso = await prisma.permisoDocumento.findUnique({
        where: { id: input.permisoId },
        include: { documento: true }
    });

    if (!permiso) {
        return { success: false, error: "El permiso no existe." };
    }

    if (permiso.otorgadoPorPerfilId !== perfilInfo.perfil.id) {
        return { success: false, error: "Solo la persona que otorgó el permiso puede revocarlo." };
    }

    if (permiso.estatus === "REVOCADO") {
        return { success: true, mensaje: "El permiso ya había sido revocado previamente." };
    }

    await prisma.permisoDocumento.update({
        where: { id: permiso.id },
        data: {
            estatus: "REVOCADO",
            revocadoAt: new Date()
        }
    });

    revalidatePath(`/mensajes/${permiso.conversacionId}`);
    revalidatePath("/perfil");

    return {
        success: true,
        mensaje: `Acceso al documento "${permiso.documento.titulo}" revocado correctamente.`
    };
}

/**
 * Valida si el usuario actual tiene autorización legal y activa para descargar o visualizar un documento compartido en chat.
 */
export async function validarDescargaDocumentoAction(input: { permisoId: number }) {
    if (!estaEncendido("chat")) return { autorizado: false, error: MENSAJE_FUNCION_APAGADA };
    const usuario = await getUsuarioAutenticado();
    if (!usuario) {
        return { autorizado: false, error: "Debe iniciar sesión para descargar documentos." };
    }

    const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
    if (!perfilInfo) {
        return { autorizado: false, error: "Perfil no identificado." };
    }

    const permiso = await prisma.permisoDocumento.findUnique({
        where: { id: input.permisoId },
        include: {
            documento: true,
            conversacion: {
                include: { participantes: true }
            },
            otorgadoPor: { select: SELECT_VISIBILIDAD_PERFIL }
        }
    });

    if (!permiso) {
        return { autorizado: false, error: "El documento solicitado no existe." };
    }

    // Si es el mismo estudiante dueño del documento, tiene acceso irrestricto
    if (permiso.otorgadoPorPerfilId === perfilInfo.perfil.id) {
        return {
            autorizado: true,
            archivoUrl: permiso.documento.archivoUrl,
            archivoNombre: permiso.documento.archivoNombre,
            archivoMime: permiso.documento.archivoMime
        };
    }

    // Si es el beneficiario (la empresa), verificar estatus del permiso
    if (permiso.beneficiarioPerfilId !== perfilInfo.perfil.id) {
        return { autorizado: false, error: "No tiene permisos para ver este documento." };
    }

    if (permiso.estatus === "REVOCADO") {
        return { autorizado: false, error: "El acceso a este documento ha sido revocado por el estudiante." };
    }

    if (permiso.expiraAt && permiso.expiraAt < new Date()) {
        return { autorizado: false, error: "El permiso de acceso a este documento ha expirado." };
    }

    if (permiso.conversacion.estatus !== "ACTIVA") {
        return { autorizado: false, error: "La conversación ya no se encuentra activa." };
    }

    // RN-GEN-05: el documento de una cuenta que ya no se muestra deja de verse.
    if (!perfilVisible(permiso.otorgadoPor)) {
        return { autorizado: false, error: AVISO_CUENTA_NO_DISPONIBLE };
    }

    // Verificar que no haya bloqueo
    const bloqueado = await existeBloqueoBilateral(permiso.otorgadoPorPerfilId, perfilInfo.perfil.id);
    if (bloqueado) {
        return { autorizado: false, error: "El acceso ha sido restringido por bloqueo entre cuentas." };
    }

    return {
        autorizado: true,
        archivoUrl: permiso.documento.archivoUrl,
        archivoNombre: permiso.documento.archivoNombre,
        archivoMime: permiso.documento.archivoMime
    };
}
