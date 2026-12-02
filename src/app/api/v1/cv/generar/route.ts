import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { generarCVAction } from "@/actions/cvGenerator";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/cv/generar — Genera el CV automático desde el perfil (móvil).
 * Delega en generarCVAction: renderiza PlantillaCV y lo guarda como CV del perfil (`ArchivoCV`, RN-POS-05).
 */
export async function POST(request: Request) {
    try {
        const session = await getSession(request);
        if (!session?.userId) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const resultado = await generarCVAction();

        if ("success" in resultado && resultado.success) {
            return NextResponse.json(resultado, { status: 201 });
        }
        return NextResponse.json(resultado, { status: 400 });
    } catch (error) {
        console.error("Error en POST /api/v1/cv/generar:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
