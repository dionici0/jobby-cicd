import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { cancelarPostulacionAction } from "@/actions/postulaciones";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorialParaApp } from "@/lib/cuentas/empresaEnHistorial";
import { avisoEmpresaDePostulacion } from "@/lib/postulaciones/misPostulaciones";

export const dynamic = "force-dynamic";

function parseId(id: string) {
    const num = Number(id);
    return Number.isInteger(num) && num > 0 ? num : null;
}

/**
 * GET /api/v1/postulaciones/[id] — Detalle de una postulación propia (móvil). `avisoEmpresa` es el aviso neutro de
 * RN-EMP-17 cuando la empresa está en correcciones, en revisión o suspendida; si no, null.
 */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const session = await getSession(request);
        if (!session?.userId) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const { id } = await context.params;
        const postulacionId = parseId(id);
        if (!postulacionId) {
            return NextResponse.json({ error: "Identificador de postulación inválido." }, { status: 400 });
        }

        const usuario = await prisma.user.findUnique({
            where: { id: session.userId },
            select: {
                rol: true,
                estadoCuenta: true,
                estudiante: { select: { id: true } },
            },
        });

        if (!usuario || usuario.estadoCuenta !== "ACTIVA" || usuario.rol !== "ESTUDIANTE" || !usuario.estudiante) {
            return NextResponse.json({ error: "No autorizado" }, { status: 403 });
        }

        const postulacion = await prisma.postulacion.findUnique({
            where: { id: postulacionId },
            include: {
                vacante: {
                    select: {
                        id: true,
                        titulo: true,
                        descripcion: true,
                        modalidad: true,
                        tipo_contrato: true,
                        estado: true,
                        municipio: true,
                        sueldo_min: true,
                        sueldo_max: true,
                        horario: true,
                        fecha_limite: true,
                        estatus: true,
                        empresa: { select: SELECT_EMPRESA_HISTORIAL },
                    },
                },
            },
        });

        if (!postulacion || postulacion.estudianteId !== usuario.estudiante.id) {
            return NextResponse.json({ error: "Postulación no encontrada." }, { status: 404 });
        }

        return NextResponse.json({
            success: true,
            data: {
                id: postulacion.id,
                estatus: postulacion.estatus,
                editableHasta: postulacion.editableHasta.toISOString(),
                canceladaAt: postulacion.canceladaAt?.toISOString() ?? null,
                resueltaAt: postulacion.resueltaAt?.toISOString() ?? null,
                createdAt: postulacion.createdAt.toISOString(),
                // RN-EMP-17 (DEC-064): el mismo aviso neutro que en la web y en la lista, o null
                avisoEmpresa: avisoEmpresaDePostulacion(postulacion.estatus, postulacion.vacante.empresa),
                vacante: { ...postulacion.vacante, empresa: empresaEnHistorialParaApp(postulacion.vacante.empresa) },
            },
        });
    } catch (error) {
        console.error("Error en GET /api/v1/postulaciones/[id]:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}

/**
 * DELETE /api/v1/postulaciones/[id] — Cancela dentro de la gracia de 5 min (móvil).
 * Delega en cancelarPostulacionAction (mismas reglas web).
 */
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
    try {
        const session = await getSession(request);
        if (!session?.userId) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const { id } = await context.params;
        const postulacionId = parseId(id);
        if (!postulacionId) {
            return NextResponse.json({ error: "Identificador de postulación inválido." }, { status: 400 });
        }

        const resultado = await cancelarPostulacionAction(postulacionId);

        if ("success" in resultado && resultado.success) {
            return NextResponse.json(resultado);
        }
        return NextResponse.json(resultado, { status: 400 });
    } catch (error) {
        console.error("Error en DELETE /api/v1/postulaciones/[id]:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
