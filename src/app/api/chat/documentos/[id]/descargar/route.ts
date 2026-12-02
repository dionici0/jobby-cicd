import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerOCrearPerfilComunidad, existeBloqueoBilateral } from "@/actions/comunidad/helpers";
import { AVISO_CUENTA_NO_DISPONIBLE, perfilVisible, SELECT_VISIBILIDAD_PERFIL } from "@/lib/cuentas/visibilidad";
import { estaEncendido, responderFuncionApagada } from "@/lib/interruptores";

export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
    if (!estaEncendido("chat")) return responderFuncionApagada();
    try {
        const { id } = await context.params;
        const permisoId = parseInt(id, 10);
        if (isNaN(permisoId)) {
            return NextResponse.json({ error: "Identificador de permiso inválido" }, { status: 400 });
        }

        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return NextResponse.json({ error: "No autorizado. Inicie sesión para acceder al documento." }, { status: 401 });
        }

        const perfilInfo = await obtenerOCrearPerfilComunidad(usuario);
        if (!perfilInfo) {
            return NextResponse.json({ error: "Perfil comunitario no encontrado." }, { status: 403 });
        }

        const permiso = await prisma.permisoDocumento.findUnique({
            where: { id: permisoId },
            include: {
                documento: true,
                conversacion: {
                    include: { participantes: true }
                },
                otorgadoPor: { select: SELECT_VISIBILIDAD_PERFIL }
            }
        });

        if (!permiso || !permiso.documento) {
            return NextResponse.json({ error: "El documento o permiso solicitado no existe." }, { status: 404 });
        }

        // Si es el estudiante que subió y otorgó el documento, acceso total
        const esOtorgante = permiso.otorgadoPorPerfilId === perfilInfo.perfil.id;
        const esBeneficiario = permiso.beneficiarioPerfilId === perfilInfo.perfil.id;

        if (!esOtorgante && !esBeneficiario) {
            return NextResponse.json({ error: "Acceso denegado. No tiene permisos sobre este documento." }, { status: 403 });
        }

        // Si es la contraparte, verificar reglas de revocación y vigencia
        if (!esOtorgante) {
            if (permiso.estatus === "REVOCADO") {
                return NextResponse.json({ error: "El acceso a este documento ha sido revocado por el estudiante." }, { status: 410 });
            }

            if (permiso.expiraAt && new Date(permiso.expiraAt) < new Date()) {
                return NextResponse.json({ error: "El permiso temporal para acceder a este documento ha expirado." }, { status: 410 });
            }

            if (permiso.conversacion.estatus !== "ACTIVA") {
                return NextResponse.json({ error: "La conversación ya no se encuentra activa." }, { status: 403 });
            }

            // RN-GEN-05: el documento de una cuenta que ya no se muestra deja de verse.
            if (!perfilVisible(permiso.otorgadoPor)) {
                return NextResponse.json({ error: AVISO_CUENTA_NO_DISPONIBLE }, { status: 403 });
            }

            const bloqueado = await existeBloqueoBilateral(permiso.otorgadoPorPerfilId, perfilInfo.perfil.id);
            if (bloqueado) {
                return NextResponse.json({ error: "Acceso restringido por bloqueo entre perfiles." }, { status: 403 });
            }
        }

        // Parsear base64 data url
        const doc = permiso.documento;
        if (doc.archivoUrl.startsWith("data:")) {
            const matches = doc.archivoUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
            if (!matches || matches.length !== 3) {
                return NextResponse.json({ error: "Formato de archivo corrupto." }, { status: 500 });
            }

            const mimeType = matches[1];
            const buffer = Buffer.from(matches[2], "base64");

            return new NextResponse(buffer, {
                status: 200,
                headers: {
                    "Content-Type": mimeType,
                    "Content-Disposition": `inline; filename="${encodeURIComponent(doc.archivoNombre)}"`,
                    "Content-Length": buffer.length.toString(),
                    "Cache-Control": "private, no-cache, no-store, must-revalidate"
                }
            });
        }

        // En caso de URL externa directa
        return NextResponse.redirect(doc.archivoUrl);
    } catch (err) {
        console.error("Error al descargar documento compartido:", err);
        return NextResponse.json({ error: "Error interno del servidor al procesar la descarga." }, { status: 500 });
    }
}
