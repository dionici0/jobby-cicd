import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import EtiquetaBeta, { TEXTO_BETA } from "@/components/comunidad/EtiquetaBeta";
import { prisma } from "@/lib/prisma";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import MuroClient from "@/components/comunidad/MuroClient";
import CrearPublicacionModal from "@/components/comunidad/CrearPublicacionModal";
import { Sparkles } from "lucide-react";
import { AVISO_SUSPENDIDA_EN_COMUNIDAD, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Comunidad Profesional | Empresa Joby UTCH",
    description: "Espacio de interacción, convocatorias y novedades profesionales compartidas por empresas validadas.",
});

export const dynamic = "force-dynamic";

export default async function EmpresaComunidadPage() {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    const muroRes = await obtenerMuroComunidadAction({ limite: 10 });
    const publicacionesIniciales = muroRes.publicaciones || [];
    const siguienteCursorInicial = muroRes.siguienteCursor ?? null;

    let vacantesDisponibles: { id: number; titulo: string }[] = [];
    const empresa = usuario?.empresa;
    const esEmpresaAprobada = empresa?.estatus_verificacion === "APROBADA";

    if (empresa && esEmpresaAprobada) {
        vacantesDisponibles = await prisma.vacante.findMany({
            where: {
                empresaId: empresa.id,
                estatus: "ABIERTA"
            },
            select: { id: true, titulo: true },
            orderBy: { createdAt: "desc" }
        });
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-6">
                <div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-700 bg-violet-50 px-2.5 py-1 rounded-full mb-2">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Comunidad Profesional Joby</span>
                        <EtiquetaBeta />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                        Muro de Publicaciones y Novedades
                    </h1>
                    <p className="text-sm text-gray-500 mt-1 max-w-xl">
                        Comparte comunicados, avisos y convocatorias con la comunidad universitaria de la UTCH.
                    </p>
                    <p className="text-xs text-amber-800 mt-1">{TEXTO_BETA}</p>
                </div>

                {esEmpresaAprobada && (
                    <div className="shrink-0">
                        <CrearPublicacionModal vacantesDisponibles={vacantesDisponibles} />
                    </div>
                )}
            </div>

            {/* RN-EMP-07 (DEC-026, DEC-064): el servidor rechaza sus comentarios y «me gusta»; aquí se avisa antes */}
            {empresa && !permisosEmpresa(empresa).interactuarEnComunidad && (
                <p role="status" className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-sm font-semibold text-zinc-700">
                    {AVISO_SUSPENDIDA_EN_COMUNIDAD}
                </p>
            )}

            <MuroClient
                publicacionesIniciales={publicacionesIniciales}
                siguienteCursorInicial={siguienteCursorInicial}
            />
        </div>
    );
}
