import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { filtroAvisosVisibles } from "@/lib/notificaciones/avisosVisibles";

export const dynamic = "force-dynamic";

/**
 * Endpoint ultraliviano para sondeo de versión de bandeja.
 * - Verifica sesión y que la cuenta de usuario esté activa.
 * - Consulta una sola fila indexada por clave primaria en BandejaEstado.
 * - Responde en < 3ms sin calcular agregaciones pesadas.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session?.userId) {
            return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
        }

        // Validar que el usuario exista y siga activo en BD
        const usuario = await prisma.user.findUnique({
            where: { id: session.userId, estadoCuenta: "ACTIVA" },
            select: { id: true }
        });

        if (!usuario) {
            return NextResponse.json({ ok: false, error: "Usuario inactivo o suspendido" }, { status: 403 });
        }

        // Obtener o inicializar BandejaEstado
        let bandeja = await prisma.bandejaEstado.findUnique({
            where: { usuarioId: usuario.id }
        });

        if (!bandeja) {
            bandeja = await prisma.bandejaEstado.upsert({
                where: { usuarioId: usuario.id },
                create: {
                    usuarioId: usuario.id,
                    revision: BigInt(1)
                },
                update: {}
            });
        }

        // Conteo rápido de no leídas con índice
        const noLeidas = await prisma.notificacion.count({
            where: {
                usuarioId: usuario.id,
                leidaAt: null,
                ...filtroAvisosVisibles(),
            }
        });

        return NextResponse.json({
            ok: true,
            revision: bandeja.revision.toString(),
            noLeidas
        }, {
            headers: {
                "Cache-Control": "private, no-cache, no-store, must-revalidate",
            }
        });

    } catch (error: any) {
        return NextResponse.json({ ok: false, error: "Error de servidor" }, { status: 500 });
    }
}
