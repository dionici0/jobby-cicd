import { redirect, notFound } from "next/navigation";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import {
    obtenerConexionesAction,
    obtenerSugerenciasConexionesAction,
} from "@/actions/comunidad/conexiones";
import { RedEstudiantilClient } from "@/components/comunidad/RedEstudiantilClient";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("comunidad", {
    title: "Mi red",
    description:
        "Conecta con compañeros de tu carrera en la UT Chetumal.",
});

export const dynamic = "force-dynamic";

interface PageProps {
    searchParams?: Promise<{ tab?: string }>;
}

export default async function MobileRedPage({ searchParams }: PageProps) {
    if (!estaEncendido("comunidad")) notFound();
    const usuario = await getUsuarioAutenticado({ incluirDetalles: false });

    if (!usuario) {
        redirect("/m/login");
    }

    if (!usuario.estudiante) {
        redirect("/m/comunidad");
    }

    const params = searchParams ? await searchParams : undefined;
    const tabInicial = params?.tab;

    const [{ conexiones, recibidas, enviadas }, sugerencias] = await Promise.all([
        obtenerConexionesAction(),
        obtenerSugerenciasConexionesAction(),
    ]);

    return (
        <>
            <MobileHeader title="Mi red" showBack backHref="/m/comunidad" />
            <div className="m-page px-4 pt-2 pb-6">
                <RedEstudiantilClient
                chatDisponible={estaEncendido("chat")}
                    tabInicial={tabInicial}
                    conexionesIniciales={conexiones as any}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    solicitudesRecibidasIniciales={recibidas as any}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    solicitudesEnviadasIniciales={enviadas as any}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    sugerenciasIniciales={sugerencias as any}
                />
            </div>
        </>
    );
}
