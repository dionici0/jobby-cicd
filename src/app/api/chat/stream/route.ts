import { NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { suscribirConversacion, suscribirPerfil } from "@/lib/chatPubSub";
import { estaEncendido, responderFuncionApagada } from "@/lib/interruptores";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * SSE Endpoint para notificaciones de chat y solicitudes en tiempo real.
 *
 * - Si recibe ?conversacionId=X: Suscribe a eventos de esa conversación específica.
 * - Si no recibe conversacionId: Suscribe a todos los eventos generales del perfil del usuario
 *   (nuevos mensajes en cualquier chat, invitaciones de contacto recibidas/respondidas).
 */
export async function GET(req: NextRequest) {
    if (!estaEncendido("chat")) return responderFuncionApagada();
    const session = await getSession();
    if (!session?.userId) {
        return new Response("No autenticado", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const convIdStr = searchParams.get("conversacionId");
    const conversacionId = convIdStr ? parseInt(convIdStr, 10) : null;

    let perfilId: number | null = null;

    try {
        const usuario = await prisma.user.findUnique({
            where: { id: session.userId },
            select: {
                estudiante: { select: { perfilComunidad: { select: { id: true } } } },
                empresa: { select: { perfilComunidad: { select: { id: true } } } }
            }
        });

        perfilId = usuario?.estudiante?.perfilComunidad?.id ?? usuario?.empresa?.perfilComunidad?.id ?? null;

        if (!perfilId) {
            return new Response("Perfil no encontrado", { status: 403 });
        }

        if (conversacionId) {
            const participacion = await prisma.participanteConversacion.findUnique({
                where: {
                    conversacionId_perfilId: {
                        conversacionId,
                        perfilId
                    }
                },
                select: { id: true }
            });
            if (!participacion) {
                return new Response("Sin acceso a esta conversación", { status: 403 });
            }
        }
    } catch {
        return new Response("Error de servidor", { status: 500 });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        start(controller) {
            controller.enqueue(encoder.encode(`retry: 5000\n\n`));

            let desuscribir: () => void;

            if (conversacionId) {
                // Suscripción específica a una conversación
                desuscribir = suscribirConversacion(conversacionId, (secuencia) => {
                    try {
                        controller.enqueue(
                            encoder.encode(`event: nuevo_mensaje\ndata: ${secuencia}\n\n`)
                        );
                    } catch {
                        // Stream cerrado
                    }
                });
            } else {
                // Suscripción general a eventos del perfil (mensajes entrantes, solicitudes)
                desuscribir = suscribirPerfil(perfilId!, (evento) => {
                    try {
                        controller.enqueue(
                            encoder.encode(`event: ${evento.tipo.toLowerCase()}\ndata: ${JSON.stringify(evento)}\n\n`)
                        );
                    } catch {
                        // Stream cerrado
                    }
                });
            }

            // Heartbeat cada 25s para mantener conexión viva en proxies
            const heartbeat = setInterval(() => {
                try {
                    controller.enqueue(encoder.encode(`: heartbeat\n\n`));
                } catch {
                    clearInterval(heartbeat);
                    desuscribir();
                }
            }, 25000);

            req.signal.addEventListener("abort", () => {
                clearInterval(heartbeat);
                desuscribir();
            });
        }
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    });
}
