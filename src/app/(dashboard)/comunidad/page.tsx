import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import MuroClient from "@/components/comunidad/MuroClient";
import CrearPublicacionModal from "@/components/comunidad/CrearPublicacionModal";
import CrearPublicacionEstudianteModal from "@/components/comunidad/CrearPublicacionEstudianteModal";
import Link from "next/link";
import { Sparkles, Users } from "lucide-react";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";
import EtiquetaBeta, { TEXTO_BETA } from "@/components/comunidad/EtiquetaBeta";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Comunidad Profesional | Joby UTCH",
    description: "Espacio de interacción, convocatorias y novedades profesionales compartidas por empresas validadas y estudiantes.",
});

export const dynamic = "force-dynamic";

export default async function ComunidadPage() {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    const muroRes = await obtenerMuroComunidadAction({ limite: 10 });
    const publicacionesIniciales = muroRes.publicaciones || [];
    const siguienteCursorInicial = muroRes.siguienteCursor ?? null;

    let vacantesDisponibles: { id: number; titulo: string }[] = [];
    const empresa = usuario?.empresa;
    const esEmpresaAprobada = empresa?.estatus_verificacion === "APROBADA";
    const esEstudiante = !!usuario?.estudiante;
    // Sin «Presencia Social» el servidor no deja publicar ni comentar (HZ-69): se avisa en lugar de un botón que falla
    const presenciaActiva = usuario?.estudiante
        ? (await prisma.perfilComunidad.findUnique({
            where: { estudianteId: usuario.estudiante.id }, select: { presenciaSocialActiva: true },
        }))?.presenciaSocialActiva ?? false
        : false;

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
            {/* Encabezado del Muro */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-6">
                <div>
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 rounded-full mb-2">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Comunidad Profesional Joby</span>
                        <EtiquetaBeta />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                        Novedades y Oportunidades
                    </h1>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-1 max-w-xl">
                        Descubre actividades, proyectos y convocatorias compartidas por empresas verificadas y compañeros universitarios.
                    </p>
                    <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">{TEXTO_BETA}</p>
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {esEstudiante && (
                        <>
                            <Link
                                href="/comunidad/red"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 text-xs font-bold rounded-xl transition-colors border border-stone-200 dark:border-stone-700 shadow-xs"
                            >
                                <Users className="w-3.5 h-3.5 text-teal-600" />
                                <span>Mi Red</span>
                            </Link>

                            <Link
                                href="/comunidad/carrera"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900 text-teal-800 dark:text-teal-300 text-xs font-bold rounded-xl transition-colors border border-teal-200 dark:border-teal-800 shadow-xs"
                            >
                                <span>Mi Carrera</span>
                            </Link>

                            {presenciaActiva && <CrearPublicacionEstudianteModal />}
                        </>
                    )}

                    {esEmpresaAprobada && (
                        <>
                            <CrearPublicacionModal vacantesDisponibles={vacantesDisponibles} />
                        </>
                    )}
                </div>
            </div>

            {esEstudiante && !presenciaActiva && (
                <p className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-900 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
                    Para publicar y comentar, activa «Presencia Social en Joby» en{" "}
                    <Link href="/configuracion" className="font-semibold underline underline-offset-2">Configuración</Link>.
                </p>
            )}

            {/* Muro Interactivo */}
            <MuroClient
                publicacionesIniciales={publicacionesIniciales}
                siguienteCursorInicial={siguienteCursorInicial}
            />
        </div>
    );
}
