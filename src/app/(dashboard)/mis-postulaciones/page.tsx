import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
    Briefcase,
    Sparkles,
    Search,
    ArrowRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import PostulacionCard from "./PostulacionCard";
import { EstatusVacante } from "@prisma/client";
import { SELECT_TARJETA_POSTULACION, aTarjetaPostulacion, conteosDePestanas, filtroPestanaPostulaciones } from "@/lib/postulaciones/misPostulaciones";
import {
    FILTROS_POSTULACIONES,
    FiltroPostulaciones,
    esFiltroPostulacionesValido,
    getFiltroPostulacionDef,
    prioridadOrdenEstatus,
} from "@/lib/vacanteEstatus";
import {
    JobyCard,
    JobyBadge,
    JobyEmptyState,
    JobyButton,
} from "@/components/joby";

const POSTULACIONES_POR_PAGINA = 20;

/** RN-POS-14: «Todas» vacía porque lo terminado hace más de 30 días ya solo está en su pestaña. Provisional (KAN-42). */
const TEXTO_SOLO_ANTIGUAS = {
    titulo: "No tienes postulaciones recientes",
    descripcion: "Las que terminaron hace más de 30 días siguen en «No seleccionadas» y «Canceladas».",
};

export default async function MisPostulacionesPage(props: {
    searchParams?: Promise<{ cursor?: string; filtro?: string }> | { cursor?: string; filtro?: string };
}) {
    const session = await getSession();
    if (!session) redirect("/login");

    const resolvedSearchParams = await props.searchParams;
    const cursorRaw = typeof resolvedSearchParams?.cursor === "string" ? resolvedSearchParams.cursor : "";
    const cursorNum = cursorRaw ? Number(cursorRaw) : null;
    const filtroRaw = typeof resolvedSearchParams?.filtro === "string" ? resolvedSearchParams.filtro : "TODAS";
    const filtroActivo: FiltroPostulaciones = esFiltroPostulacionesValido(filtroRaw)
        ? filtroRaw
        : "TODAS";
    const filtroDef = getFiltroPostulacionDef(filtroActivo);

    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { estudiante: { select: { id: true } } }
    });

    if (!usuario?.estudiante) redirect("/");

    const estudianteId = usuario.estudiante.id;

    // RN-POS-14 (DEC-041): el filtro de la pestaña va en la consulta, así la página, los conteos y «Cargar más»
    // coinciden con lo que se ve. Paginación por cursor: se trae una de más para saber si hay más. El cursor se
    // excluye por id y no con `skip: 1`: si la tarjeta del cursor ya no cumple el filtro (cambió de estatus o
    // cumplió 30 días), `skip` se saltaría la siguiente.
    const ahora = new Date();
    const filtro = filtroPestanaPostulaciones(estudianteId, filtroActivo, ahora);
    const [postulacionesCrudas, conteoPorEstatus, totalTodas] = await Promise.all([
        prisma.postulacion.findMany({
            where: cursorNum ? { AND: [filtro, { id: { not: cursorNum } }] } : filtro,
            take: POSTULACIONES_POR_PAGINA + 1,
            ...(cursorNum ? { cursor: { id: cursorNum } } : {}),
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            // RN-POS-12, RN-POS-05: solo lo que la tarjeta muestra
            select: SELECT_TARJETA_POSTULACION,
        }),
        // Conteo por estatus para las pestañas: cada una cuenta todas las suyas
        prisma.postulacion.groupBy({
            by: ["estatus"],
            where: { estudianteId },
            _count: { _all: true },
        }),
        // «Todas» cuenta lo mismo que muestra: sin las terminadas hace más de 30 días
        prisma.postulacion.count({ where: filtroPestanaPostulaciones(estudianteId, "TODAS", ahora) }),
    ]);

    const hayMas = postulacionesCrudas.length > POSTULACIONES_POR_PAGINA;
    const visibles = hayMas ? postulacionesCrudas.slice(0, POSTULACIONES_POR_PAGINA) : postulacionesCrudas;
    const siguienteCursor = hayMas ? visibles[visibles.length - 1].id : null;

    const postulaciones = [...visibles].sort((a, b) => {
        const pa = prioridadOrdenEstatus(a.vacante.estatus as EstatusVacante)
        const pb = prioridadOrdenEstatus(b.vacante.estatus as EstatusVacante)
        if (pa !== pb) return pa - pb
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    }).map(aTarjetaPostulacion);

    // Conteos de los chips de filtro. El encabezado cuenta todas las postulaciones del estudiante; la pestaña
    // «Todas», solo las que muestra
    const { conteos: conteosPorFiltro, total } = conteosDePestanas(conteoPorEstatus, totalTodas);
    // RN-POS-14: tiene postulaciones, pero todas terminaron hace más de 30 días
    const soloAntiguas = filtroActivo === "TODAS" && totalTodas === 0 && total > 0;

    const buildHref = (filtro: FiltroPostulaciones, cursor?: number | null) => {
        const params = new URLSearchParams();
        if (filtro !== "TODAS") params.set("filtro", filtro);
        if (cursor != null) params.set("cursor", String(cursor));
        const qs = params.toString();
        return qs ? `/mis-postulaciones?${qs}` : "/mis-postulaciones";
    };

    return (
        <div className="space-y-6 sm:space-y-8 pb-12 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* ============= HERO ============= */}
            <JobyCard
                variant="default"
                padding="none"
                className="overflow-hidden border-border joby-hero-gradient"
            >
                <div className="relative p-6 sm:p-8 lg:p-10">
                    <div className="flex items-start gap-4">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 bg-primary/10 dark:bg-primary/15 rounded-2xl flex items-center justify-center shadow-lg shadow-primary/10 shrink-0">
                            <Briefcase className="w-7 h-7 sm:w-8 sm:h-8 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <JobyBadge tone="primary" icon={<Sparkles className="w-3.5 h-3.5" />}>
                                Panel de seguimiento
                            </JobyBadge>
                            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-foreground tracking-tighter mt-2">
                                Mis Postulaciones
                            </h1>
                            <p className="text-muted-foreground mt-2 max-w-2xl text-sm sm:text-base font-medium">
                                Gestiona tus <span className="text-foreground font-bold">{total}</span> aplicaciones
                                en tiempo real. Tienes <span className="text-primary font-bold">5 minutos de gracia</span> para
                                hacer ajustes después de postularte.
                            </p>
                        </div>
                    </div>

                    </div>
            </JobyCard>

            {/* ============= PILLS DE FILTRO ============= */}
            <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest pr-1 shrink-0">
                    Filtrar
                </span>
                {FILTROS_POSTULACIONES.map((f) => {
                    const activo = f.id === filtroActivo;
                    const count = conteosPorFiltro[f.id];
                    return (
                        <Link
                            key={f.id}
                            href={buildHref(f.id)}
                            scroll={false}
                            className={cn(
                                "px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                                "flex items-center gap-2 shrink-0",
                                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                                activo
                                    ? "bg-primary text-primary-foreground shadow-md shadow-primary/25"
                                    : "bg-card text-muted-foreground border border-border hover:border-primary/40 hover:bg-primary/[0.04]"
                            )}
                            aria-current={activo ? "page" : undefined}
                        >
                            {f.nombre}
                            <span
                                className={cn(
                                    "text-[10px] px-1.5 py-0.5 rounded-full font-black tabular-nums leading-none",
                                    activo
                                        ? "bg-white/20 text-primary-foreground"
                                        : "bg-muted text-muted-foreground"
                                )}
                            >
                                {count}
                            </span>
                        </Link>
                    );
                })}
            </div>

            {/* ============= LISTA ============= */}
            {postulaciones.length === 0 ? (
                <JobyEmptyState
                    tone="primary"
                    icon={<Search className="w-7 h-7" />}
                    title={
                        soloAntiguas
                            ? TEXTO_SOLO_ANTIGUAS.titulo
                            : filtroActivo === "TODAS"
                                ? "Aún no has postulado a ninguna vacante"
                                : `No tienes postulaciones en “${filtroDef.nombre}”`
                    }
                    description={
                        soloAntiguas
                            ? TEXTO_SOLO_ANTIGUAS.descripcion
                            : filtroActivo === "TODAS"
                                ? "Explora las vacantes disponibles y comienza tu historial profesional en la UT Chetumal."
                                : "Cambia de filtro o postula a una nueva vacante para ver más resultados."
                    }
                    action={
                        filtroActivo === "TODAS" ? (
                            <JobyButton
                                variant="gradient"
                                size="lg"
                                rightIcon={<ArrowRight className="w-4 h-4" />}
                            >
                                <Link href="/inicio" className="text-inherit">
                                    Explorar Vacantes
                                </Link>
                            </JobyButton>
                        ) : (
                            <JobyButton variant="outline" size="default">
                                <Link href="/mis-postulaciones" className="text-inherit">
                                    Ver todas
                                </Link>
                            </JobyButton>
                        )
                    }
                />
            ) : (
                <>
                    <div className="grid grid-cols-1 gap-5 sm:gap-6">
                        {postulaciones.map((p, idx) => (
                            <PostulacionCard
                                key={p.id}
                                postulacion={p}
                                index={idx}
                            />
                        ))}
                    </div>

                    {hayMas && siguienteCursor !== null && (
                        <div className="flex justify-center pt-2">
                            <Link
                                href={buildHref(filtroActivo, siguienteCursor)}
                                className={cn(
                                    "px-8 py-3 rounded-2xl text-sm font-bold transition-all",
                                    "bg-card border border-border hover:border-primary/40 hover:bg-primary/[0.04]",
                                    "text-foreground hover:text-primary",
                                    "shadow-sm hover:shadow-md"
                                )}
                            >
                                Cargar más postulaciones
                            </Link>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}