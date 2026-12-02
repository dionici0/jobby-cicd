import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import AvisoVacantePendiente from "@/components/perfil/AvisoVacantePendiente";
import FormPaso1 from "./FormPaso1";

export default async function Paso1Page() {
    const session = await getSession();
    if (!session) redirect("/login");

    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        include: { estudiante: true }
    });

    if (!usuario?.estudiante) redirect("/inicio");

    // Extraemos los datos actuales para que el formulario no aparezca vacío si ya los había llenado
    const valoresIniciales = {
        estado: usuario.estudiante.estado || "",
        municipio: usuario.estudiante.municipio || "",
        reubicacion: usuario.estudiante.reubicacion || "NO_DISPONIBLE",
        tipos_contrato: usuario.estudiante.tipos_contrato || ["ESTADIA"],
        bio: usuario.estudiante.bio || "",
        telefono: usuario.estudiante.telefono || "",
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="mb-6 empty:hidden">
                <AvisoVacantePendiente usuarioId={session.userId} regresarAutomaticamente={false} />
            </div>
            <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Sobre ti</h2>
            <FormPaso1 valoresIniciales={valoresIniciales} />
        </div>
    );
}