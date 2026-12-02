import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encodeId } from "@/lib/hash";
import { encodeId as encodeIdSqids } from "@/lib/utils/hash";
import { esVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { SELECT_VISIBILIDAD_EMPRESA } from "@/lib/cuentas/visibilidad";
import { decodeId } from "@/lib/hash";

export const dynamic = "force-dynamic";

/**
 * GET /api/vacantes/[id] — Detalle público de vacante (web, TV y móvil).
 * Acepta id numérico o hash ofuscado (Base36/Sqids). Solo devuelve vacantes
 * visibles para estudiantes (ABIERTA + empresa APROBADA y con la cuenta activa + vigente).
 */
export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> },
) {
    try {
        const { id } = await context.params;
        const vacanteId = decodeId(id);
        if (!vacanteId) {
            return NextResponse.json({ success: false, error: "Vacante no encontrada" }, { status: 404 });
        }

        const vacante = await prisma.vacante.findUnique({
            where: { id: vacanteId },
            include: {
                empresa: {
                    select: {
                        id: true,
                        nombre_comercial: true,
                        logo_url: true,
                        municipio: true,
                        estado: true,
                        ...SELECT_VISIBILIDAD_EMPRESA, // RN-GEN-05
                    },
                },
            },
        });

        if (!vacante || !vacante.empresa || !esVisibleParaEstudiantes(vacante)) {
            return NextResponse.json({ success: false, error: "Vacante no encontrada" }, { status: 404 });
        }

        const origin = request.nextUrl.origin;
        const baseUrl =
            process.env.NEXT_PUBLIC_APP_URL ||
            (process.env.VERCEL_PROJECT_PRODUCTION_URL
                ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
                : process.env.VERCEL_URL
                  ? `https://${process.env.VERCEL_URL}`
                  : origin);

        const empresaId = vacante.empresaId || vacante.empresa?.id;
        const empresaHash = encodeId(empresaId);
        const vacanteHash = encodeId(vacante.id);
        const shortUrl = `${baseUrl}/e/${empresaHash}?vacante=${vacanteHash}`;
        const qrUrl = `${baseUrl}/api/qr?data=${encodeURIComponent(shortUrl)}&dark=009374`;

        return NextResponse.json({
            success: true,
            data: {
                id: vacante.id,
                idHash: encodeIdSqids(vacante.id),
                idHashBase36: vacanteHash,
                titulo: vacante.titulo,
                descripcion: vacante.descripcion,
                tipo_contrato: vacante.tipo_contrato,
                modalidad: vacante.modalidad,
                estado: vacante.estado,
                municipio: vacante.municipio,
                habilidades_req: vacante.habilidades_req,
                idiomas_req: vacante.idiomas_req,
                sueldo_min: vacante.sueldo_min,
                sueldo_max: vacante.sueldo_max,
                horario: vacante.horario,
                fecha_limite: vacante.fecha_limite ? vacante.fecha_limite.toISOString() : null,
                createdAt: vacante.createdAt.toISOString(),
                empresa: vacante.empresa
                    ? {
                        id: vacante.empresa.id,
                        idHash: empresaHash,
                        nombre_comercial: vacante.empresa.nombre_comercial,
                        logo_url: vacante.empresa.logo_url,
                        municipio: vacante.empresa.municipio,
                        estado: vacante.empresa.estado,
                    }
                    : null,
                shortUrl,
                qrUrl,
            },
        });
    } catch (error) {
        console.error("Error en GET /api/vacantes/[id]:", error);
        return NextResponse.json({ success: false, error: "Error interno del servidor" }, { status: 500 });
    }
}
