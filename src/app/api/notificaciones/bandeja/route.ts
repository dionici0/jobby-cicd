import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { SELECT_ACTOR_NOTIFICACION, describirActorNotificacion } from "@/lib/notificaciones/actorNotificacion";
import { contarPostulacionesSinAbrir, type PostulacionesNuevas } from "@/lib/notificaciones/postulacionesNuevas";
import { permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { filtroAvisosVisibles } from "@/lib/notificaciones/avisosVisibles";

export const dynamic = "force-dynamic";

/**
 * Endpoint de polling para la campana de notificaciones.
 * Devuelve:
 *  - revision actual del usuario
 *  - noLeidas
 *  - recientes: las últimas 10 notificaciones para alimentar el dropdown
 *  - postulacionesNuevas (solo empresas): las que todavía no abre, por vacante (RN-NOT-02, DEC-068, KAN-43)
 *
 * El cliente hace polling cada 30s. Cuando la revision cambia, vuelve a llamar
 * para refrescar la lista.
 */
export async function GET() {
    try {
        const session = await getSession();
        if (!session?.userId) {
            return NextResponse.json({ ok: false, error: "No autenticado" }, { status: 401 });
        }

        const usuario = await prisma.user.findUnique({
            where: { id: session.userId, estadoCuenta: "ACTIVA" },
            select: { id: true, empresa: { select: { id: true, estatus_verificacion: true, primeraAprobacionAt: true } } }
        });

        if (!usuario) {
            return NextResponse.json({ ok: false, error: "Usuario inactivo o suspendido" }, { status: 403 });
        }

        // Solo cuenta mientras abrir el expediente la marque «Vista» (aprobada o en correcciones): suspendida no ve a sus
        // candidatos y en revisión no cambia su estado (RN-EMP-07, KAN-37; revisión de KAN-43)
        const empresa = usuario.empresa && permisosEmpresa(usuario.empresa).avanzarCandidatos ? usuario.empresa : null;
        const [bandeja, noLeidas, recientes, postulacionesNuevas] = await Promise.all([
            prisma.bandejaEstado.upsert({
                where: { usuarioId: usuario.id },
                create: { usuarioId: usuario.id, revision: BigInt(1) },
                update: {},
            }),
            prisma.notificacion.count({
                where: { usuarioId: usuario.id, leidaAt: null, ...filtroAvisosVisibles() },
            }),
            prisma.notificacion.findMany({
                where: { usuarioId: usuario.id, ...filtroAvisosVisibles() },
                orderBy: { createdAt: "desc" },
                take: 10,
                include: {
                    actorPerfil: { select: SELECT_ACTOR_NOTIFICACION },
                },
            }),
            empresa ? contarPostulacionesSinAbrir(empresa.id) : Promise.resolve<PostulacionesNuevas | null>(null),
        ]);

        return NextResponse.json({
            ok: true,
            revision: bandeja.revision.toString(),
            noLeidas,
            recientes: recientes.map(n => ({
                id: n.id,
                tipo: n.tipo,
                titulo: n.titulo,
                mensaje: n.mensaje,
                enlace: n.enlace,
                datos: n.datos,
                leidaAt: n.leidaAt,
                createdAt: n.createdAt,
                actor: describirActorNotificacion(n.actorPerfil),
            })),
            ...(postulacionesNuevas ? { postulacionesNuevas } : {}),
        }, {
            headers: {
                "Cache-Control": "private, no-cache, no-store, must-revalidate",
            },
        });
    } catch (error: any) {
        return NextResponse.json({ ok: false, error: "Error de servidor" }, { status: 500 });
    }
}
