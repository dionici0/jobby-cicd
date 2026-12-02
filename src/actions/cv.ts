"use server";

import { getSession } from "@/lib/session";
import { revalidatePath } from "next/cache";
import { marcarPerfilCompletoSiAplica, revalidateDashboardEstudiante } from "@/lib/syncPerfilEstudiante";
import { validarPdfSeguro } from "@/lib/fileSecurity";
import { cambiarCVDelPerfil, dataUrlPdf, MAX_BYTES_CV } from "@/lib/cv/archivoCV";
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";

function revalidarPerfil() {
    revalidatePath("/perfil");
    revalidatePath("/perfil/editar/paso-3");
}

/** RN-POS-05 (DEC-042): el CV queda una sola vez en `ArchivoCV`; el anterior se borra si ya nada lo usa. */
export async function uploadCVAction(formData: FormData) {
    try {
        const session = await getSession();
        if (!session) return { error: "No autorizado" };

        const file = formData.get("cv") as File | null;
        const validacion = await validarPdfSeguro(file, MAX_BYTES_CV);
        if (!validacion.valido || !validacion.buffer) {
            return { error: validacion.error || "Archivo PDF inválido" };
        }

        const { estudianteId } = await cambiarCVDelPerfil(session.userId, validacion.buffer);

        revalidarPerfil();
        await marcarPerfilCompletoSiAplica(estudianteId);
        revalidateDashboardEstudiante();

        // `/api/v1/cv/subir` devuelve esta respuesta tal cual a la app
        return { success: true, url: dataUrlPdf(validacion.buffer) };
    } catch (error) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message };
        console.error("Error al subir CV:", error);
        return { error: "Ocurrió un error al guardar el archivo" };
    }
}

/** Quita el CV del perfil; las postulaciones conservan el suyo (RN-POS-05) y el archivo sin uso se borra. */
export async function deleteCVAction() {
    try {
        const session = await getSession();
        if (!session) return { error: "No autorizado" };

        const { estudianteId, teniaCV } = await cambiarCVDelPerfil(session.userId, null);
        if (!teniaCV) return { error: "El estudiante no tiene un CV registrado" };

        revalidarPerfil();
        await marcarPerfilCompletoSiAplica(estudianteId);
        revalidateDashboardEstudiante();

        return { success: true };
    } catch (error) {
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message };
        console.error("Error al eliminar CV:", error);
        return { error: "Ocurrió un error al eliminar el archivo" };
    }
}
