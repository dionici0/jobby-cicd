import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";
import VacantesCarousel from "@/components/VacantesCarousel";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";

export const dynamic = "force-dynamic";

export const generateMetadata = metadatosSiEncendido("tv", {
    title: "Joby TV | Cartelera de Vacantes",
    description: "Visualizador para Smart TV y pantallas públicas de las vacantes activas en Joby",
    // RN-VAC-03: muestra las mismas vacantes que el catálogo, así que tampoco se indexa (PM, 2026-11-09)
    robots: { index: false },
});

export default async function TVDisplayPage() {
    // DEC-087: con la cartelera apagada, `/tv` responde "no encontrado" sin consultar la base
    if (!estaEncendido("tv")) notFound();

    // Vacantes abiertas y vigentes de empresas aprobadas con la cuenta activa (RN-GEN-05)
    const vacantes = await prisma.vacante.findMany({
        where: filtroVacanteVisibleParaEstudiantes(),
        include: {
            empresa: {
                select: {
                    id: true,
                    nombre_comercial: true,
                    logo_url: true,
                },
            },
        },
        orderBy: {
            createdAt: "desc",
        },
    });

    if (vacantes.length === 0) {
        return (
            <div className="w-screen h-screen bg-slate-950 flex flex-col items-center justify-center p-8 text-center text-white">
                <div className="w-16 h-16 bg-teal-500/10 border border-teal-500/20 rounded-3xl flex items-center justify-center mb-4 text-teal-400 font-black text-2xl">
                    TV
                </div>
                <h3 className="text-2xl font-black mb-2">No hay vacantes abiertas en este momento</h3>
                <p className="text-slate-400 max-w-md text-sm">
                    Las vacantes publicadas y aprobadas aparecerán automáticamente aquí en rotación continua con su respectivo código QR.
                </p>
            </div>
        );
    }

    return (
        <main className="w-screen h-screen bg-white overflow-hidden">
            <VacantesCarousel vacantes={vacantes} />
        </main>
    );
}
