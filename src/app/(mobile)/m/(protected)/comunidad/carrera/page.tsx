import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { redirect, notFound } from "next/navigation";
import { obtenerMiGrupoCarreraAction } from "@/actions/comunidad/gruposCarrera";
import GrupoCarreraClient from "@/components/comunidad/GrupoCarreraClient";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Mi carrera",
    description:
        "Comunidad académica de tu carrera en la UT Chetumal: proyectos, dudas y recursos.",
});

export const dynamic = "force-dynamic";

interface Props {
    searchParams: Promise<{ carreraId?: string }>;
}

export default async function MobileCarreraPage({ searchParams }: Props) {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });
    if (!usuario) {
        redirect("/m/login");
    }

    const { carreraId } = await searchParams;
    const carreraIdNum = carreraId ? parseInt(carreraId, 10) : undefined;
    const res = await obtenerMiGrupoCarreraAction(carreraIdNum);

    if (!res.success || !res.grupo) {
        return (
            <>
                <MobileHeader
                    title="Mi carrera"
                    showBack
                    backHref="/m/comunidad"
                />
                <div className="m-page px-5 py-12 text-center">
                    <h1 className="text-lg font-bold text-foreground">
                        {res.error || "No fue posible cargar el grupo de carrera."}
                    </h1>
                </div>
            </>
        );
    }

    return (
        <>
            <MobileHeader
                title="Mi carrera"
                showBack
                backHref="/m/comunidad"
            />
            <div className="m-page px-4 pt-2 pb-6">
                <GrupoCarreraClient
                    grupo={res.grupo}
                    publicacionesIniciales={res.publicaciones || []}
                    todasLasCarreras={res.todasLasCarreras || []}
                    carreraActualId={res.carreraActualId}
                    esMiCarrera={res.esMiCarrera}
                    usuarioId={res.usuarioId}
                />
            </div>
        </>
    );
}
