import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, SearchX } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";
import { CONTRATOS_CATALOGO, MODALIDADES_CATALOGO, consultaCatalogo, filtroCatalogoVacantes, leerFiltrosCatalogo, type ParametrosCatalogo } from "@/lib/vacantes/catalogo";
import { SELECT_VACANTE_MOVIL, TAMANO_PAGINA_MOVIL, aTarjetaVacanteMovil } from "@/lib/mobile/vacantesMovil";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { MobileVacanteCard } from "@/components/mobile/vacantes/MobileVacanteCard";
import { BuscadorVacantes } from "@/components/mobile/vacantes/BuscadorVacantes";
import { FiltrosVacantesSheet } from "@/components/mobile/vacantes/FiltrosVacantesSheet";
import { strings } from "@/components/mobile/strings";

export const metadata: Metadata = { title: "Vacantes" };
export const dynamic = "force-dynamic";

const t = strings.es.vacantes;
const MODALIDADES = MODALIDADES_CATALOGO.map((valor) => ({ valor, etiqueta: etiquetaModalidad(valor) }));
const CONTRATOS = CONTRATOS_CATALOGO.map((valor) => ({ valor, etiqueta: etiquetaContrato(valor) }));

/** DEC-095: el catálogo de la app, con la misma visibilidad, búsqueda y filtros que `/vacantes`, de 10 en 10. */
export default async function VacantesMovilPage({ searchParams }: { searchParams: Promise<ParametrosCatalogo> }) {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ESTUDIANTE"], incluirDetalles: false });
    if (!usuario?.estudiante) redirect("/m/login");

    const filtros = leerFiltrosCatalogo(await searchParams);
    const ahora = new Date();
    const where = filtroCatalogoVacantes(filtros, ahora);
    const [total, vacantes, postuladas] = await Promise.all([
        prisma.vacante.count({ where }),
        prisma.vacante.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            skip: (filtros.pagina - 1) * TAMANO_PAGINA_MOVIL,
            take: TAMANO_PAGINA_MOVIL,
            select: SELECT_VACANTE_MOVIL,
        }),
        prisma.postulacion.findMany({ where: { estudianteId: usuario.estudiante.id }, select: { vacanteId: true } }),
    ]);
    const idsPostuladas = new Set(postuladas.map((p) => p.vacanteId));
    const tarjetas = vacantes.map((v) => aTarjetaVacanteMovil(v, idsPostuladas.has(v.id), ahora));
    const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA_MOVIL));
    const conFiltros = Boolean(filtros.q || filtros.modalidad || filtros.tipoContrato);
    const href = (pagina: number) => `/m/vacantes${consultaCatalogo(filtros, pagina)}`;

    return (
        <div className="flex flex-col flex-1">
            <MobileHeader
                title={t.titulo}
                right={
                    <span className="min-w-8 h-8 px-2 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center font-bold text-xs" aria-label={`${total} vacantes`}>
                        {total}
                    </span>
                }
            />
            <main className="m-page px-4 pt-3 space-y-4">
                <div className="flex items-center gap-2">
                    <BuscadorVacantes inicial={filtros.q} />
                    <FiltrosVacantesSheet modalidades={MODALIDADES} contratos={CONTRATOS} modalidadActual={filtros.modalidad} contratoActual={filtros.tipoContrato} />
                </div>

                {tarjetas.length > 0 ? (
                    <div className="space-y-3">
                        {tarjetas.map((vacante) => <MobileVacanteCard key={vacante.hash} vacante={vacante} />)}
                        {paginas > 1 && (
                            <nav className="pt-2 pb-4 flex items-center justify-between text-xs font-semibold" aria-label="Páginas">
                                {filtros.pagina > 1 ? (
                                    <Link href={href(filtros.pagina - 1)} className="m-press inline-flex items-center h-9 px-3 rounded-xl border border-border bg-card">
                                        <ChevronLeft className="w-4 h-4 me-1" aria-hidden />{t.anterior}
                                    </Link>
                                ) : <span className="inline-flex items-center h-9 px-3 opacity-40"><ChevronLeft className="w-4 h-4 me-1" aria-hidden />{t.anterior}</span>}
                                <span className="text-muted-foreground">{filtros.pagina} de {paginas}</span>
                                {filtros.pagina < paginas ? (
                                    <Link href={href(filtros.pagina + 1)} className="m-press inline-flex items-center h-9 px-3 rounded-xl border border-border bg-card">
                                        {t.siguiente}<ChevronRight className="w-4 h-4 ms-1" aria-hidden />
                                    </Link>
                                ) : <span className="inline-flex items-center h-9 px-3 opacity-40">{t.siguiente}<ChevronRight className="w-4 h-4 ms-1" aria-hidden /></span>}
                            </nav>
                        )}
                    </div>
                ) : (
                    <div className="py-16 px-6 text-center space-y-3">
                        <div className="w-14 h-14 rounded-2xl bg-secondary text-muted-foreground flex items-center justify-center mx-auto">
                            <SearchX className="w-7 h-7" aria-hidden />
                        </div>
                        <h2 className="text-base font-bold text-foreground">{t.sinResultados}</h2>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                            {conFiltros ? t.sinResultadosConFiltros : t.sinResultadosSinFiltros}
                        </p>
                    </div>
                )}
            </main>
        </div>
    );
}
