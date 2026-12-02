import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { EstatusVacante } from "@prisma/client";
import { aVacanteEmpresaDTO, seleccionVacanteEmpresa } from "@/lib/vacanteEmpresa";
import { vacantesEliminables } from "@/lib/vacanteEliminacion";
import { idsRetiradas, motivosDeRetiro } from "@/lib/vacanteRetiro";
import { ordenarVacantesPorEstatus } from "@/lib/vacanteEstatus";
import { sincronizarVacantesVencidas } from "@/lib/vacanteEstatus.server";
import VacantesClient, { type FiltroVacantes } from "@/components/empresa/VacantesClient";
import { avisoVacantesEmpresa, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { obtenerOpcionesDeSugerencia } from "@/lib/habilidadesUsadas";

const FILTROS_VALIDOS: FiltroVacantes[] = ["activas", "vencidas", "cerradas"];

function filtroDesdeParams(tab: unknown): FiltroVacantes {
    return FILTROS_VALIDOS.includes(tab as FiltroVacantes) ? (tab as FiltroVacantes) : "activas";
}

function wherePorFiltro(filtro: FiltroVacantes, empresaId: number) {
    if (filtro === "vencidas") return { empresaId, estatus: EstatusVacante.VENCIDA };
    if (filtro === "cerradas") return { empresaId, estatus: EstatusVacante.CERRADA };
    return { empresaId, estatus: { in: [EstatusVacante.ABIERTA, EstatusVacante.PAUSADA] } };
}

export default async function VacantesPage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string }>;
}) {
    const usuario = await getUsuarioAutenticado({
        rolesPermitidos: ["EMPRESA"],
        incluirDetalles: false,
    });
    if (!usuario?.empresa) redirect("/login?tipo=empresa");
    const empresa = usuario.empresa;

    const filtroTab = filtroDesdeParams((await searchParams).tab);

    // La sincronización de vencidas es una escritura de mantenimiento: corre tras
    // la respuesta para mantener puro el render del servidor.
    after(() => {
        sincronizarVacantesVencidas(empresa.id).catch((error) => {
            console.error("Error al sincronizar vacantes vencidas:", error);
        });
    });

    const [filas, totalVacantes, opcionesHabilidades] = await Promise.all([
        prisma.vacante.findMany({
            where: wherePorFiltro(filtroTab, empresa.id),
            select: seleccionVacanteEmpresa,
            orderBy: { createdAt: "desc" },
        }),
        prisma.vacante.count({ where: { empresaId: empresa.id } }),
        // DEC-089: el catálogo y las habilidades que ya usan otros perfiles y vacantes
        obtenerOpcionesDeSugerencia(),
    ]);
    // RN-VAC-08: el botón «Eliminar Vacante» usa la misma revisión que el servidor, en una sola tanda. Una
    // empresa no aprobada no puede eliminar (RN-VAC-01), así que no se consulta.
    const eliminables = permisosEmpresa(empresa).gestionarVacantes
        ? await vacantesEliminables(prisma, filas)
        : new Set<number>();
    // RN-VAC-12: el motivo de las que retiró la escuela, en una sola consulta
    const motivosRetiro = await motivosDeRetiro(prisma, idsRetiradas(filas));
    const vacantes = filas.map((fila) => aVacanteEmpresaDTO(fila, eliminables, motivosRetiro));

    return (
        <VacantesClient
            vacantes={ordenarVacantesPorEstatus(vacantes)}
            totalVacantes={totalVacantes}
            permisos={permisosEmpresa(empresa)}
            aviso={avisoVacantesEmpresa(empresa)}
            filtroTab={filtroTab}
            opcionesHabilidades={opcionesHabilidades}
        />
    );
}
