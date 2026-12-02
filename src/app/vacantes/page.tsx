import Link from "next/link";
import type { Metadata } from "next";
import { Search, MapPin, Briefcase, Building2, Clock, ChevronRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { encodeId } from "@/lib/hash";
import { CONTRATOS_CATALOGO, MODALIDADES_CATALOGO, consultaCatalogo, filtroCatalogoVacantes, leerFiltrosCatalogo, type ParametrosCatalogo } from "@/lib/vacantes/catalogo";
import { formatearFechaGuardada, formatearInstante } from "@/lib/fechasChetumal";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";
import { urlImagenEmpresa } from "@/lib/imagenes/imagenesEmpresa";

const PAGE_SIZE = 12;

// RN-VAC-03 (DEC-036): el catálogo se ve sin cuenta, pero pide a los buscadores no indexarlo
export const metadata: Metadata = { robots: { index: false } };

/** La fecha límite es de calendario (guardada a medianoche UTC): se muestra con su fecha guardada (RN-GEN-04). */
const formatFecha = (fecha: Date): string => formatearFechaGuardada(fecha, "corta");

export const dynamic = "force-dynamic";

export default async function VacantesPublicasPage({
    searchParams,
}: {
    searchParams: Promise<ParametrosCatalogo>;
}) {
    const filtros = leerFiltrosCatalogo(await searchParams);
    const { q, modalidad, tipoContrato, pagina: page } = filtros;
    // RN-VAC-04 + RN-GEN-05: la misma visibilidad que el catálogo de la app (DEC-095)
    const where = filtroCatalogoVacantes(filtros);

    const [total, vacantes] = await Promise.all([
        prisma.vacante.count({ where }),
        prisma.vacante.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * PAGE_SIZE,
            take: PAGE_SIZE,
            select: {
                id: true,
                titulo: true,
                descripcion: true,
                modalidad: true,
                tipo_contrato: true,
                municipio: true,
                estado: true,
                fecha_limite: true,
                createdAt: true,
                empresa: {
                    select: {
                        id: true,
                        nombre_comercial: true,
                        logo_url: true,
                        municipio: true,
                        estado: true,
                    },
                },
            },
        }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

    const buildHref = (pagina: number) => `/vacantes${consultaCatalogo(filtros, pagina)}`;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
            <header className="bg-white border-b border-slate-200 sticky top-0 z-30 backdrop-blur">
                <div className="container mx-auto max-w-6xl px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
                    <Link href="/" className="text-sm font-semibold text-slate-600 hover:text-emerald-600">
                        ← Volver al inicio
                    </Link>
                    <Link href="/login" className="text-sm font-semibold text-emerald-600 hover:text-emerald-700">
                        Iniciar sesión
                    </Link>
                </div>
            </header>

            <section className="container mx-auto max-w-6xl px-4 sm:px-6 py-10">
                <header className="mb-8">
                    <h1 className="text-3xl font-black tracking-tight text-slate-900">
                        Vacantes disponibles
                    </h1>
                    <p className="mt-2 text-sm text-slate-600 max-w-2xl">
                        Explora oportunidades publicadas por empresas verificadas. No necesitas cuenta para verlas; sí la necesitas para postularte.
                    </p>
                </header>

                <form className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-6" action="/vacantes">
                    <div className="sm:col-span-6 flex items-center bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
                        <Search className="w-4 h-4 text-slate-400 mr-2" />
                        <input
                            name="q"
                            defaultValue={q}
                            placeholder="Buscar por título, descripción o empresa"
                            className="flex-1 outline-none text-sm placeholder:text-slate-400"
                        />
                    </div>
                    <select
                        name="modalidad"
                        defaultValue={modalidad ?? ""}
                        className="sm:col-span-3 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm shadow-sm"
                    >
                        <option value="">Modalidad (todas)</option>
                        {MODALIDADES_CATALOGO.map((opcion) => (
                            <option key={opcion} value={opcion}>{etiquetaModalidad(opcion)}</option>
                        ))}
                    </select>
                    <select
                        name="tipo_contrato"
                        defaultValue={tipoContrato ?? ""}
                        className="sm:col-span-3 bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm shadow-sm"
                    >
                        <option value="">Contrato (todos)</option>
                        {CONTRATOS_CATALOGO.map((opcion) => (
                            <option key={opcion} value={opcion}>{etiquetaContrato(opcion)}</option>
                        ))}
                    </select>
                </form>

                <p className="text-xs text-slate-500 mb-4">
                    {total === 0
                        ? "No hay vacantes con esos filtros."
                        : `${total} vacante${total === 1 ? "" : "s"} encontrada${total === 1 ? "" : "s"}.`}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {vacantes.map((vacante) => {
                        const hashEmpresa = encodeId(vacante.empresa.id);
                        const hashVacante = encodeId(vacante.id);
                        const destino = `/perfil-publico-empresa/${hashEmpresa}?vacante=${hashVacante}`;
                        // HZ-133: el logo va por su dirección, no dentro del HTML
                        const logo = urlImagenEmpresa(vacante.empresa.id, "logo", vacante.empresa.logo_url);
                        return (
                            <article
                                key={vacante.id}
                                className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow"
                            >
                                <header className="flex items-start gap-3">
                                    <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                                        {logo ? (
                                            <img
                                                src={logo}
                                                alt={vacante.empresa.nombre_comercial}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <Building2 className="w-5 h-5 text-slate-400" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h2 className="text-base font-black text-slate-900 leading-tight line-clamp-2">
                                            {vacante.titulo}
                                        </h2>
                                        <p className="text-xs font-semibold text-slate-500 mt-0.5 truncate">
                                            {vacante.empresa.nombre_comercial}
                                        </p>
                                    </div>
                                </header>
                                <p className="text-sm text-slate-600 mt-3 line-clamp-3">
                                    {vacante.descripcion}
                                </p>
                                <dl className="flex flex-wrap gap-2 mt-4 text-xs font-semibold text-slate-500">
                                    <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-full">
                                        <Briefcase className="w-3 h-3" />
                                        {etiquetaContrato(vacante.tipo_contrato)}
                                    </span>
                                    <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-full">
                                        <MapPin className="w-3 h-3" />
                                        {vacante.municipio || "Sin ubicación"} · {etiquetaModalidad(vacante.modalidad)}
                                    </span>
                                    {vacante.fecha_limite && (
                                        <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 px-2 py-1 rounded-full">
                                            <Clock className="w-3 h-3" />
                                            Cierra {formatFecha(vacante.fecha_limite)}
                                        </span>
                                    )}
                                </dl>
                                <footer className="mt-4 flex items-center justify-between">
                                    <span className="text-[10px] uppercase tracking-widest font-bold text-slate-400">
                                        {/* HZ-118: la publicación es un instante: el día de Chetumal, no el de UTC */}
                                        Publicada {formatearInstante(vacante.createdAt, "corta")}
                                    </span>
                                    <Link
                                        href={destino}
                                        className="inline-flex items-center gap-1 text-sm font-bold text-emerald-600 hover:text-emerald-700"
                                    >
                                        Ver detalle
                                        <ChevronRight className="w-4 h-4" />
                                    </Link>
                                </footer>
                            </article>
                        );
                    })}
                </div>

                {totalPages > 1 && (
                    <nav className="mt-8 flex items-center justify-between text-sm font-semibold text-slate-500">
                        {page > 1 ? (
                            <Link href={buildHref(page - 1)} className="hover:text-emerald-600">
                                ← Página anterior
                            </Link>
                        ) : (
                            <span className="opacity-40">← Página anterior</span>
                        )}
                        <span>
                            Página {page} de {totalPages}
                        </span>
                        {page < totalPages ? (
                            <Link href={buildHref(page + 1)} className="hover:text-emerald-600">
                                Página siguiente →
                            </Link>
                        ) : (
                            <span className="opacity-40">Página siguiente →</span>
                        )}
                    </nav>
                )}
            </section>
        </div>
    );
}
