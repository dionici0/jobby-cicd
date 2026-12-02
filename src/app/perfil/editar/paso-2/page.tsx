import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import AvisoVacantePendiente from "@/components/perfil/AvisoVacantePendiente";
import FormPaso2 from "./FormPaso2";
import { obtenerOpcionesDeSugerencia } from "@/lib/habilidadesUsadas";

export default async function Paso2Page() {
    const session = await getSession();
    if (!session) redirect("/login");

    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        include: { estudiante: true }
    });

    if (!usuario?.estudiante) redirect("/inicio");

    const valoresIniciales = {
        habilidades: usuario.estudiante.habilidades ?? [],
        idiomas: usuario.estudiante.idiomas ?? [],
    };
    // DEC-089: el catálogo y las habilidades que ya usan otros perfiles y vacantes
    const opciones = await obtenerOpcionesDeSugerencia();

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="mb-6 empty:hidden">
                <AvisoVacantePendiente usuarioId={session.userId} regresarAutomaticamente={false} />
            </div>
            <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Tus Armas</h2>
            <FormPaso2 valoresIniciales={valoresIniciales} opciones={opciones} />
        </div>
    );
}