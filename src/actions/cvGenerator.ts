"use server";

import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { renderToBuffer } from '@react-pdf/renderer';
import { PlantillaCV } from "@/lib/pdf/PlantillaCV";
import fs from "fs";
import path from "path";
import { revalidatePath } from "next/cache";
import { marcarPerfilCompletoSiAplica, revalidateDashboardEstudiante } from "@/lib/syncPerfilEstudiante";
import { validarPdfSeguro } from "@/lib/fileSecurity";
import { cambiarCVDelPerfil, dataUrlPdf, MAX_BYTES_CV } from "@/lib/cv/archivoCV";
import { actualizarSeccionesPropias } from "@/lib/cv/seccionesMagicCV";
import {
    aplicarRetoques, experienciasDelCV, experienciasDelPerfilParaCV, retoquesDelEditor, retoquesGuardados,
} from "@/lib/cv/experienciasMagicCV";
import { guardarBorradorMagicCV, type ConfigBorradorMagicCV } from "@/lib/cv/borradorMagicCV";
import { normalizarListaHabilidades } from "@/lib/habilidades";
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import React from 'react';


function isPerfilVacio(estudiante: any) {
    const hasBio = !!estudiante.bio?.trim();
    const hasHabilidades = estudiante.habilidades && estudiante.habilidades.length > 0;
    const hasIdiomas = estudiante.idiomas && estudiante.idiomas.length > 0;
    const hasExperiencias = estudiante.experiencias && estudiante.experiencias.length > 0;
    const hasProyectos = estudiante.proyectos && estudiante.proyectos.length > 0;
    const hasEducacion = estudiante.educacion_extra && estudiante.educacion_extra.length > 0;

    return !hasBio && !hasHabilidades && !hasIdiomas && !hasExperiencias && !hasProyectos && !hasEducacion;
}

function isDraftPerfilVacio(estudiante: any, updatedData?: any) {
    const bio = updatedData?.bio !== undefined ? updatedData.bio : estudiante.bio;
    const hasBio = !!bio?.trim();
    
    const habilidades = updatedData?.habilidades !== undefined ? updatedData.habilidades : estudiante.habilidades;
    const hasHabilidades = habilidades && habilidades.length > 0;

    const idiomas = updatedData?.idiomas !== undefined ? updatedData.idiomas : estudiante.idiomas;
    const hasIdiomas = idiomas && idiomas.length > 0;
    
    const experiencias = updatedData?.experiencias !== undefined ? updatedData.experiencias : estudiante.experiencias;
    const hasExperiencias = experiencias && experiencias.length > 0;
    
    const proyectos = updatedData?.proyectos !== undefined ? updatedData.proyectos : estudiante.proyectos;
    const hasProyectos = proyectos && proyectos.length > 0;

    const educacion = updatedData?.educacion_extra !== undefined ? updatedData.educacion_extra : estudiante.educacion_extra;
    const hasEducacion = educacion && educacion.length > 0;

    return !hasBio && !hasHabilidades && !hasIdiomas && !hasExperiencias && !hasProyectos && !hasEducacion;
}


export async function generarCVAction() {
    try {
        const session = await getSession();
        if (!session) return { error: "No autorizado" };

        const usuarioInfo = await prisma.user.findUnique({
            where: { id: session.userId },
            include: {
                estudiante: {
                    include: {
                        universidad: true,
                        carrera: true,
                        proyectos: true,
                        educacion_extra: true,
                    }
                }
            }
        });

        if (!usuarioInfo || !usuarioInfo.estudiante) {
            return { error: "Estudiante no encontrado" };
        }

        // HZ-124: las experiencias de «Mi Perfil», con los retoques del borrador
        const draft = await prisma.magicCVDraft.findUnique({
            where: { estudianteId: usuarioInfo.estudiante.id }
        });
        const estudiante = { ...usuarioInfo.estudiante, experiencias: await experienciasDelCV(usuarioInfo.estudiante.id, draft?.draftState) };

        if (isPerfilVacio(estudiante)) {
            return { error: "No puedes generar un currículum vacío. Por favor, añade información a tu perfil primero (como biografía, habilidades o experiencia laboral)." };
        }

        // Limpiar archivo viejo si existe (omitido en vercel)

        // Preparar data para el PDF
        const dataParaPDF = {
            foto_perfil_url: estudiante.foto_perfil_url ? path.join(process.cwd(), "public", estudiante.foto_perfil_url) : undefined,
            nombre: estudiante.nombre,
            apellidoPaterno: estudiante.apellidoPaterno,
            apellidoMaterno: estudiante.apellidoMaterno || "",
            correo: usuarioInfo.correo,
            municipio: estudiante.municipio || "",
            estado: estudiante.estado || "",
            carrera: estudiante.carrera.nombre,
            habilidades: estudiante.habilidades,
            idiomas: estudiante.idiomas,
            bio: estudiante.bio || "",
            experiencias: estudiante.experiencias,
            proyectos: estudiante.proyectos,
            educacion_extra: estudiante.educacion_extra
        };

        // El borrador previo conserva estilos y ordenamiento
        let accentColor = '#0F766E';
        let showPhoto = true;
        let templateInfo = undefined;
        let styling = undefined;

        if (draft) {
            accentColor = draft.colorAcento;
            const draftState = (draft.draftState as any) || {};
            showPhoto = draftState.showPhoto ?? true;
            
            const tId = draft.templateId || '1';
            const PLANTILLAS_CONFIG = [
              { id: '1', base: 'moderno', variante: 'classic' },
              { id: '2', base: 'moderno', variante: 'left' },
              { id: '3', base: 'moderno', variante: 'compact' },
              { id: '4', base: 'minimalista', variante: 'classic' },
              { id: '5', base: 'minimalista', variante: 'modern' },
              { id: '6', base: 'ejecutivo', variante: 'classic' },
              { id: '7', base: 'ejecutivo', variante: 'modern' },
              { id: '8', base: 'creativo', variante: 'classic' },
              { id: '9', base: 'creativo', variante: 'split' },
              { id: '10', base: 'minimalista_centrado', variante: 'classic' },
              { id: '11', base: 'creativo', variante: 'cards' },
              { id: '12', base: 'minimalista_centrado', variante: 'clean' },
              { id: '13', base: 'tradicional', variante: 'serif' }
            ];
            const currentT = PLANTILLAS_CONFIG.find(t => t.id === tId) || PLANTILLAS_CONFIG[0];
            templateInfo = {
                base: currentT.base,
                variante: currentT.variante,
                sections: draftState.sections
            };
            styling = {
                fontSize: draftState.fontSize,
                lineSpacing: draftState.lineSpacing,
                fontFamily: draftState.fontFamily
            };
        }

        // Renderizar PDF a buffer
        const buffer = await renderToBuffer(React.createElement(PlantillaCV, { 
            data: dataParaPDF,
            accentColor,
            showPhoto,
            templateInfo,
            styling
        }) as any);

        // RN-POS-05 (DEC-042): una sola vez en `ArchivoCV`; el anterior se borra si ya nada lo usa
        await cambiarCVDelPerfil(session.userId, buffer);

        revalidatePath("/perfil");
        revalidatePath("/perfil/editar/paso-3");
        await marcarPerfilCompletoSiAplica(estudiante.id);
        revalidateDashboardEstudiante();

        // `/api/v1/cv/generar` devuelve esta respuesta tal cual a la app
        return { success: true, url: dataUrlPdf(buffer) };
    } catch (error) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message };
        console.error("Error al generar CV:", error);
        return { error: "Ocurrió un error al generar el CV automático" };
    }
}

export async function getEstudianteCVDataAction() {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };
    
    const usuarioInfo = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
            estudiante: {
                include: {
                    universidad: true,
                    carrera: true,
                    proyectos: true,
                    educacion_extra: true,
                }
            }
        }
    });

    if (!usuarioInfo || !usuarioInfo.estudiante) {
        return { error: "Estudiante no encontrado" };
    }

    const est = usuarioInfo.estudiante;
    
    // Obtener borrador si existe
    const draft = await prisma.magicCVDraft.findUnique({
        where: { estudianteId: est.id }
    });
    
    let fotoUrl: string | undefined = undefined;
    if (est.foto_perfil_url) {
        if (est.foto_perfil_url.startsWith('http') || est.foto_perfil_url.startsWith('data:')) {
            fotoUrl = est.foto_perfil_url;
        } else {
            // Ruta local heredada: leer del disco y convertir a data URL para que
            // @react-pdf/renderer en el cliente (Browser) pueda renderizar la imagen.
            // El servidor de Next sirve /public, pero el renderer cliente NO puede
            // resolver rutas absolutas del filesystem (C:\...) ni rutas relativas
            // contra un origin arbitrario: necesita un blob embebido.
            try {
                const photoPath = path.join(process.cwd(), "public", est.foto_perfil_url);
                if (fs.existsSync(photoPath)) {
                    const bitmap = fs.readFileSync(photoPath);
                    const base64Data = bitmap.toString("base64");
                    const ext = path.extname(est.foto_perfil_url).toLowerCase();
                    let mimeType = "image/jpeg";
                    if (ext === ".png") mimeType = "image/png";
                    else if (ext === ".gif") mimeType = "image/gif";
                    else if (ext === ".webp") mimeType = "image/webp";
                    fotoUrl = `data:${mimeType};base64,${base64Data}`;
                }
            } catch (err) {
                console.error("Error al leer la foto de perfil para base64:", err);
            }
        }
    }

    const data = {
        nombre: est.nombre,
        apellidoPaterno: est.apellidoPaterno,
        apellidoMaterno: est.apellidoMaterno || "",
        correo: usuarioInfo.correo,
        municipio: est.municipio || "",
        estado: est.estado || "",
        carrera: est.carrera.nombre,
        habilidades: est.habilidades,
        idiomas: est.idiomas,
        bio: est.bio || "",
        foto_perfil_url: fotoUrl,
        // HZ-124: las de «Mi Perfil», con los retoques del borrador
        experiencias: await experienciasDelCV(est.id, draft?.draftState),
        proyectos: est.proyectos,
        educacion_extra: est.educacion_extra,
        // Inyectamos layout previo si existe
        draftConfig: draft ? {
            templateId: draft.templateId,
            colorAcento: draft.colorAcento,
            ...((draft.draftState as any) || {})
        } : null
    };

    return { success: true, data };
}

/**
 * Persiste solo el borrador (template, estilos, secciones, visibilidad)
 * y los textos editables (bio, experiencias, proyectos, educación, habilidades, idiomas).
 * NO regenera ni guarda PDF. Usado por el auto-save del Magic CV Builder.
 */
export async function saveMagicCVDraftAction(payload: {
    bio?: string;
    carrera?: string;
    experiencias?: any[];
    proyectos?: any[];
    educacion_extra?: any[];
    habilidades?: string[];
    idiomas?: string[];
    draftConfig?: ConfigBorradorMagicCV;
}) {
    try {
        const session = await getSession();
        if (!session) return { success: false, error: "No autorizado" };

        const estudiante = await prisma.estudiante.findUnique({
            where: { usuarioId: session.userId },
            include: {
                proyectos: true,
                educacion_extra: true,
            }
        });

        if (!estudiante) return { success: false, error: "Estudiante no encontrado" };

        const { bio, experiencias, proyectos, educacion_extra, habilidades, idiomas, draftConfig } = payload || {};

        // 1. Actualizar campos directos del estudiante
        await prisma.estudiante.update({
            where: { id: estudiante.id },
            data: {
                ...(bio !== undefined ? { bio } : {}),
                ...(habilidades !== undefined ? { habilidades: normalizarListaHabilidades(habilidades || []) } : {}),
                ...(idiomas !== undefined ? { idiomas: idiomas || [] } : {}),
            }
        });

        // 2. Proyectos y educación: solo los del estudiante (HZ-121)
        await actualizarSeccionesPropias(estudiante.id, { proyectos, educacion_extra });

        // 3. HZ-124: los retoques de las experiencias y la configuración van al borrador, sin tocar el perfil
        const borrador = await prisma.magicCVDraft.findUnique({ where: { estudianteId: estudiante.id }, select: { draftState: true } });
        const retoquesExperiencias = experiencias === undefined ? undefined
            : retoquesDelEditor(experiencias, await experienciasDelPerfilParaCV(estudiante.id), retoquesGuardados(borrador?.draftState));
        await guardarBorradorMagicCV(estudiante.id, borrador?.draftState, { config: draftConfig, retoquesExperiencias });

        return { success: true };
    } catch (e: any) {
        console.error("saveMagicCVDraftAction:", e);
        return { success: false, error: e?.message || "Error al guardar borrador" };
    }
}

export async function saveMagicCVAction(formData: FormData) {
    try {
        const session = await getSession();
        if (!session) return { error: "No autorizado" };

        const estudiante = await prisma.estudiante.findUnique({
            where: { usuarioId: session.userId },
            include: {
                proyectos: true,
                educacion_extra: true,
            }
        });

        if (!estudiante) return { error: "Estudiante no encontrado" };

        const pdfBlob = formData.get("pdfBlob");
        if (!pdfBlob) return { error: "No se generó el archivo PDF" };
        // HZ-81: lo que manda el navegador se revisa igual que la subida normal, antes de guardar nada
        const validacion = await validarPdfSeguro(pdfBlob instanceof File ? pdfBlob : null, MAX_BYTES_CV);
        if (!validacion.valido || !validacion.buffer) {
            return { error: validacion.error || "El archivo generado no es un PDF válido." };
        }

        const updatedDataStr = formData.get("updatedData") as string | null;
        let updatedData = null;
        if (updatedDataStr) {
            updatedData = JSON.parse(updatedDataStr);
        }

        const borrador = await prisma.magicCVDraft.findUnique({ where: { estudianteId: estudiante.id }, select: { draftState: true } });
        const experienciasPerfil = await experienciasDelPerfilParaCV(estudiante.id);
        const experiencias = aplicarRetoques(experienciasPerfil, borrador?.draftState);
        if (isDraftPerfilVacio({ ...estudiante, experiencias }, updatedData)) {
            return { error: "No puedes generar un currículum vacío. Por favor, añade información a tu perfil primero (como biografía, habilidades o experiencia laboral)." };
        }

        if (updatedData) {
            
            // 1. Update Bio, Habilidades e Idiomas on Estudiante
            await prisma.estudiante.update({
                where: { id: estudiante.id },
                data: {
                    bio: updatedData.bio,
                    habilidades: normalizarListaHabilidades(updatedData.habilidades || []),
                    idiomas: updatedData.idiomas || []
                }
            });

            // 2. Proyectos y educación: solo los del estudiante (HZ-121)
            await actualizarSeccionesPropias(estudiante.id, { proyectos: updatedData.proyectos, educacion_extra: updatedData.educacion_extra });

            // 3. HZ-124: los retoques de las experiencias y la configuración van al borrador, sin tocar el perfil
            const retoquesExperiencias = updatedData.experiencias === undefined ? undefined
                : retoquesDelEditor(updatedData.experiencias, experienciasPerfil, retoquesGuardados(borrador?.draftState));
            await guardarBorradorMagicCV(estudiante.id, borrador?.draftState, { config: updatedData.draftConfig, retoquesExperiencias });
        }

        // RN-POS-05 (DEC-042): una sola vez en `ArchivoCV`; el anterior se borra si ya nada lo usa
        await cambiarCVDelPerfil(session.userId, validacion.buffer);

        revalidatePath("/perfil");
        revalidatePath("/perfil/editar/paso-3");
        await marcarPerfilCompletoSiAplica(estudiante.id);
        revalidateDashboardEstudiante();

        // Misma forma de respuesta que la subida normal
        return { success: true, url: dataUrlPdf(validacion.buffer) };
    } catch (e) {
        if (e instanceof ErrorProcesoSeleccion) return { error: e.message };
        console.error("Error al guardar Magic CV:", e);
        return { error: "Ocurrió un error al guardar tu CV interactivo." };
    }
}
