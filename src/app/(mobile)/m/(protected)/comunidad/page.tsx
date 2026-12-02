import Link from "next/link";
import { Users, GraduationCap } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import { obtenerMiPerfilComunidadAction } from "@/actions/comunidad/perfil";
import MuroClient from "@/components/comunidad/MuroClient";
import CrearPublicacionEstudianteModal from "@/components/comunidad/CrearPublicacionEstudianteModal";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";
import EtiquetaBeta, { TEXTO_BETA } from "@/components/comunidad/EtiquetaBeta";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Comunidad",
    description: "Novedades y publicaciones de la comunidad universitaria.",
});

export const dynamic = "force-dynamic";

export default async function MobileComunidadPage() {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });

    const [muroRes, perfilRes] = await Promise.all([
        obtenerMuroComunidadAction({ limite: 10 }),
        obtenerMiPerfilComunidadAction(),
    ]);

    const publicacionesIniciales = muroRes.publicaciones || [];
    const siguienteCursorInicial = muroRes.siguienteCursor ?? null;
    const puedePublicar = !!perfilRes?.perfil?.presenciaSocialActiva;

    return (
        <>
            <MobileHeader
                title="Comunidad"
                right={
                    <>
                        <Link
                            href="/m/comunidad/carrera"
                            aria-label="Mi carrera"
                            title="Mi carrera"
                            className="m-press m-no-tap-highlight w-10 h-10 rounded-full inline-flex items-center justify-center text-foreground hover:bg-secondary/60 transition-colors"
                        >
                            <GraduationCap className="w-5 h-5" />
                        </Link>
                        <Link
                            href="/m/comunidad/red"
                            aria-label="Mi red estudiantil"
                            title="Mi red"
                            className="m-press m-no-tap-highlight w-10 h-10 rounded-full inline-flex items-center justify-center text-foreground hover:bg-secondary/60 transition-colors"
                        >
                            <Users className="w-5 h-5" />
                        </Link>
                    </>
                }
            />

            <div className="m-page px-4 pt-3 space-y-4">
                <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <EtiquetaBeta />
                    <span>{TEXTO_BETA}</span>
                </p>
                {/* CTA de publicar, condicionada al toggle de comunidad */}
                {usuario?.estudiante && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3.5 py-3 shadow-sm">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-foreground leading-tight">
                                {puedePublicar
                                    ? "¿Quieres compartir algo con la comunidad?"
                                    : "Publicar está desactivado"}
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                {puedePublicar
                                    ? "Proyectos, aprendizajes, certificaciones o logros."
                                    : "Activa 'Permitir publicar' en Configuración."}
                            </p>
                        </div>
                        {puedePublicar && <CrearPublicacionEstudianteModal />}
                    </div>
                )}

                <MuroClient
                    publicacionesIniciales={publicacionesIniciales}
                    siguienteCursorInicial={siguienteCursorInicial}
                />
            </div>
        </>
    );
}
