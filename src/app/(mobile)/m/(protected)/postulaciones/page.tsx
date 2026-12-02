import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { cn } from "@/lib/utils";
import { SELECT_TARJETA_POSTULACION, aTarjetaPostulacion, conteosDePestanas, filtroPestanaPostulaciones } from "@/lib/postulaciones/misPostulaciones";
import { FILTROS_POSTULACIONES, esFiltroPostulacionesValido, type FiltroPostulaciones } from "@/lib/vacanteEstatus";
import { POSTULACIONES_POR_PAGINA_MOVIL, aTarjetaPostulacionMovil } from "@/lib/mobile/postulacionesMovil";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { MobilePostulacionCard } from "@/components/mobile/postulaciones/MobilePostulacionCard";
import { strings } from "@/components/mobile/strings";

export const metadata: Metadata = { title: "Mis postulaciones" };
export const dynamic = "force-dynamic";

const t = strings.es.postulaciones;

function href(filtro: FiltroPostulaciones, cursor?: number) {
    const params = new URLSearchParams();
    if (filtro !== "TODAS") params.set("filtro", filtro);
    if (cursor) params.set("cursor", String(cursor));
    const consulta = params.toString();
    return consulta ? `/m/postulaciones?${consulta}` : "/m/postulaciones";
}

/**
 * DEC-095: «Mis postulaciones» en la app, con las pestañas y las reglas de la web (RN-POS-14): «Todas» deja fuera lo
 * terminado hace más de 30 días y «Cargar más» va por cursor, de 10 en 10.
 */
export default async function PostulacionesMovilPage({ searchParams }: { searchParams: Promise<{ filtro?: string; cursor?: string }> }) {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["ESTUDIANTE"], incluirDetalles: false });
    if (!usuario?.estudiante) redirect("/m/login");
    const estudianteId = usuario.estudiante.id;

    const params = await searchParams;
    const filtro: FiltroPostulaciones = esFiltroPostulacionesValido(params.filtro) ? params.filtro : "TODAS";
    const cursor = Number.parseInt(params.cursor ?? "", 10) || null;
    const ahora = new Date();
    const where = filtroPestanaPostulaciones(estudianteId, filtro, ahora);
    const [leidas, porEstatus, totalTodas] = await Promise.all([
        prisma.postulacion.findMany({
            where: cursor ? { AND: [where, { id: { not: cursor } }] } : where,
            ...(cursor ? { cursor: { id: cursor } } : {}),
            take: POSTULACIONES_POR_PAGINA_MOVIL + 1,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: SELECT_TARJETA_POSTULACION,
        }),
        prisma.postulacion.groupBy({ by: ["estatus"], where: { estudianteId }, _count: { _all: true } }),
        prisma.postulacion.count({ where: filtroPestanaPostulaciones(estudianteId, "TODAS", ahora) }),
    ]);
    const hayMas = leidas.length > POSTULACIONES_POR_PAGINA_MOVIL;
    const visibles = hayMas ? leidas.slice(0, POSTULACIONES_POR_PAGINA_MOVIL) : leidas;
    const tarjetas = visibles.map((p) => aTarjetaPostulacionMovil(aTarjetaPostulacion(p)));
    const { conteos, total } = conteosDePestanas(porEstatus, totalTodas);
    const soloAntiguas = filtro === "TODAS" && totalTodas === 0 && total > 0;

    return (
        <div className="flex flex-col flex-1">
            <MobileHeader title={t.titulo} />
            <main className="m-page px-4 pt-3 space-y-4">
                <nav className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" aria-label="Pestañas">
                    {FILTROS_POSTULACIONES.map((f) => {
                        const activa = f.id === filtro;
                        return (
                            <Link
                                key={f.id}
                                href={href(f.id)}
                                scroll={false}
                                aria-current={activa ? "page" : undefined}
                                className={cn(
                                    "m-press shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border",
                                    activa ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border",
                                )}
                            >
                                {f.nombre}
                                <span className={cn("text-[10px] px-1.5 rounded-full tabular-nums", activa ? "bg-white/20" : "bg-muted")}>{conteos[f.id]}</span>
                            </Link>
                        );
                    })}
                </nav>

                {tarjetas.length > 0 ? (
                    <div className="space-y-3">
                        {tarjetas.map((p) => <MobilePostulacionCard key={p.hash} postulacion={p} />)}
                        {hayMas && (
                            <Link href={href(filtro, visibles[visibles.length - 1].id)} className="m-press block text-center h-11 leading-[2.75rem] rounded-xl border border-border bg-card text-sm font-bold">
                                {t.cargarMas}
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="py-14 px-6 text-center space-y-3">
                        <div className="w-14 h-14 rounded-2xl bg-secondary text-muted-foreground flex items-center justify-center mx-auto">
                            <Inbox className="w-7 h-7" aria-hidden />
                        </div>
                        <h2 className="text-base font-bold text-foreground">
                            {soloAntiguas ? t.soloAntiguas : filtro === "TODAS" ? t.vacias : t.vaciasFiltro}
                        </h2>
                        <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                            {soloAntiguas ? t.soloAntiguasTexto : filtro === "TODAS" ? t.vaciasTexto : t.vaciasFiltroTexto}
                        </p>
                        <Link href="/m/vacantes" className="m-press inline-flex h-10 px-4 items-center rounded-xl bg-primary text-primary-foreground text-sm font-bold">
                            {t.explorar}
                        </Link>
                    </div>
                )}
            </main>
        </div>
    );
}
