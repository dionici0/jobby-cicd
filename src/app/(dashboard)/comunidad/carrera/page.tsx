import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { redirect, notFound } from "next/navigation";
import { obtenerMiGrupoCarreraAction } from "@/actions/comunidad/gruposCarrera";
import GrupoCarreraClient from "@/components/comunidad/GrupoCarreraClient";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Comunidad por Carrera | Joby UTCH",
    description: "Espacio de interacción, dudas y proyectos para estudiantes de tu carrera en la UT Chetumal.",
});

export const dynamic = "force-dynamic";

interface Props {
    searchParams: Promise<{ carreraId?: string }>;
}

export default async function CarreraComunidadPage({ searchParams }: Props) {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    if (!usuario) {
        redirect("/login");
    }

    const { carreraId } = await searchParams;
    const carreraIdNum = carreraId ? parseInt(carreraId, 10) : undefined;

    const res = await obtenerMiGrupoCarreraAction(carreraIdNum);

    if (!res.success || !res.grupo) {
        return (
            <div className="max-w-4xl mx-auto px-4 py-12 text-center">
                <h1 className="text-xl font-bold text-stone-800 dark:text-stone-200">
                    {res.error || "No fue posible cargar el grupo de carrera."}
                </h1>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto px-4 py-8">
            <GrupoCarreraClient
                grupo={res.grupo}
                publicacionesIniciales={res.publicaciones || []}
                todasLasCarreras={res.todasLasCarreras || []}
                carreraActualId={res.carreraActualId}
                esMiCarrera={res.esMiCarrera}
                usuarioId={res.usuarioId}
            />
        </div>
    );
}
