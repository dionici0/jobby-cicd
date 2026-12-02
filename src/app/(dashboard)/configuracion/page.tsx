import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { estaEncendido } from "@/lib/interruptores";
import FormConfiguracion from "./FormConfiguracion";
import SeccionComunidadConfiguracion from "@/components/comunidad/SeccionComunidadConfiguracion";

export default async function ConfiguracionPage() {
    const session = await getSession();
    if (!session) redirect("/login");

    const usuarioInfo = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
            estudiante: true,
        },
    });

    if (!usuarioInfo || !usuarioInfo.estudiante) {
        redirect("/inicio");
    }

    const carreras = await prisma.carrera.findMany({
        orderBy: {
            nombre: "asc",
        },
    });

    const estudiante = usuarioInfo.estudiante;

    const estudianteData = {
        nombre: estudiante.nombre,
        apellidoPaterno: estudiante.apellidoPaterno,
        apellidoMaterno: estudiante.apellidoMaterno,
        matricula: estudiante.matricula,
        carreraId: estudiante.carreraId,
        nombre_modificado_at: estudiante.nombre_modificado_at,
        cambio_carrera_usado: estudiante.cambio_carrera_usado,
        periodo_academico: estudiante.periodo_academico,
        estatus_academico: estudiante.estatus_academico,
    };

    const relojDisponible = estaEncendido("reloj");
    const relojVinculadoDb = relojDisponible
        ? await prisma.deviceLinkCode.findFirst({
            where: {
                usuarioId: session.userId,
                status: "VINCULADO",
            },
        })
        : null;

    // Con la comunidad apagada (RN-GEN-01) no se consulta su perfil ni aparece su sección
    const comunidadDisponible = estaEncendido("comunidad");
    const perfilComunidadDb = comunidadDisponible
        ? await prisma.perfilComunidad.findUnique({
            where: { estudianteId: estudiante.id },
        })
        : null;

    const perfilComunidadData = {
        presenciaSocialActiva: perfilComunidadDb?.presenciaSocialActiva ?? false,
        permitirPropuestas: perfilComunidadDb?.permitirPropuestas ?? false,
        biografiaCorta: perfilComunidadDb?.biografiaCorta ?? null,
    };

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto space-y-6 pb-12">
            <FormConfiguracion
                estudiante={estudianteData}
                carreras={carreras}
                relojDisponible={relojDisponible}
                relojVinculado={!!relojVinculadoDb}
            />
            {comunidadDisponible && <SeccionComunidadConfiguracion perfilInicial={perfilComunidadData} />}
        </div>
    );
}

