import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
    Briefcase,
    ChevronRight,
    Edit3,
    FileText,
    Globe2,
    Languages,
    MapPin,
    Settings,
    Sparkles,
    University,
    Wrench,
} from "lucide-react";
import ListaProyectos from "@/app/perfil/components/ListaProyectos";
import ListaEducacion from "@/app/perfil/components/ListaEducacion";
import AvatarEditor from "@/app/perfil/components/AvatarEditor";
import GestionCV from "@/app/perfil/components/GestionCV";
import CompartirPerfil from "@/app/perfil/components/CompartirPerfil";
import { SeccionExperiencias } from "@/components/perfil/SeccionExperiencias";
import { obtenerMisExperienciasAction } from "@/actions/experiencias/gestion";
import { obtenerEstadiasYPostulacionesAceptadasAction } from "@/actions/experiencias/acreditaciones";
import { enlacePerfilPublico } from "@/lib/perfilPublico/enlace";
import { calcularProgresoEstudiante } from "@/lib/perfilEstudiante";
import { estaEncendido } from "@/lib/interruptores";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";
import { URL_CV_PERFIL } from "@/lib/cv/archivoCV";
import AvisoVacantePendiente from "@/components/perfil/AvisoVacantePendiente";

interface ExperienciaResumen {
    id: number;
    estatusConfirmacion: string;
    postulacionId: number | null;
    [key: string]: unknown;
}

interface EmpresaDisponible {
    id: number;
    nombre_comercial: string;
    logo_url?: string | null;
    estatus_verificacion?: string;
}
import {
    JobyButton,
    JobyBadge,
    JobyCard,
    JobyStat,
    JobyResponsiveCardGrid,
} from "@/components/joby";
import { etiquetaContrato } from "@/lib/etiquetasVacante";

export default async function PerfilPage() {
    const session = await getSession();
    if (!session) redirect("/login");
    // DEC-090: con las acreditaciones apagadas no se ven las insignias ni su contador
    const acreditacionesDisponibles = estaEncendido("acreditaciones");

    const [
        usuarioInfo,
        experienciasAcreditadas,
        estadiasJoby,
        empresasDisponibles,
    ] = await Promise.all([
        prisma.user.findUnique({
            where: { id: session.userId },
            include: {
                estudiante: {
                    include: {
                        universidad: true,
                        carrera: true,
                        experiencias: true,
                        proyectos: true,
                        educacion_extra: true,
                    },
                },
            },
        }),
        obtenerMisExperienciasAction(),
        obtenerEstadiasYPostulacionesAceptadasAction(),
        // RN-GEN-05: solo se pueden elegir empresas que se muestran (cuenta activa y aprobada).
        prisma.empresa.findMany({
            where: EMPRESA_VISIBLE,
            // Sin el logo: nadie lo muestra aquí y con cada empresa aprobada la página pesaba más (HZ-133)
            select: { id: true, nombre_comercial: true },
            orderBy: { nombre_comercial: "asc" },
        }),
    ]);

    if (!usuarioInfo || !usuarioInfo.estudiante) {
        return <div>Error: Perfil no encontrado</div>;
    }

    const estudiante = usuarioInfo.estudiante;
    const enlaces = estudiante.enlaces
        ? (estudiante.enlaces as {
              linkedin?: string;
              github?: string;
              portafolio?: string;
          })
        : {};

    // HZ-09: las experiencias que agrega en esta página también cuentan en la barra
    const progreso = calcularProgresoEstudiante({ ...estudiante, experienciasAcreditadas });
    const insigniaCount = (experienciasAcreditadas as ExperienciaResumen[]).filter(
        (e) =>
            e.estatusConfirmacion === "CONFIRMADA_EMPRESA" ||
            e.estatusConfirmacion === "CONFIRMADA_INSTITUCION" ||
            e.estatusConfirmacion === "ACREDITACION_AUTOMATICA"
    ).length;
    const trayectoriaCount = (experienciasAcreditadas as ExperienciaResumen[]).filter(
        (e) => !e.postulacionId
    ).length;
    const habilidadesCount = estudiante.habilidades?.length || 0;
    const idiomasCount = estudiante.idiomas?.length || 0;

    const reubicacionLabels: Record<string, string> = {
        NO_DISPONIBLE: "Solo mi ciudad",
        DENTRO_DEL_ESTADO: "Nivel estatal",
        NACIONAL: "Nacional",
        INTERNACIONAL: "Internacional",
    };

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-7xl mx-auto space-y-6 pb-16">
            {/* RN-CTA-16: la vacante que eligió antes de completar su perfil */}
            <AvisoVacantePendiente usuarioId={session.userId} />

            {/* VOLVER */}
            <div>
                <Link
                    href="/inicio"
                    className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors group"
                >
                    <ChevronRight className="size-4 mr-1 rotate-180 group-hover:-translate-x-0.5 transition-transform" />
                    Volver a inicio
                </Link>
            </div>

            {/* ============================================================ */}
            {/* HERO DE IDENTIDAD                                              */}
            {/* ============================================================ */}
            <JobyCard variant="default" padding="none" className="overflow-hidden border-border joby-hero-gradient">
                <div className="relative p-6 sm:p-8 lg:p-10">
                    <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
                        {/* Avatar + identidad */}
                        <div className="flex items-start gap-4 sm:gap-5 min-w-0 flex-1">
                            <AvatarEditor
                                fotoActualUrl={estudiante.foto_perfil_url}
                                iniciales={estudiante.nombre.charAt(0)}
                            />
                            <div className="min-w-0 space-y-3 flex-1">
                                <div>
                                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                                        {estudiante.nombre}{" "}
                                        {estudiante.apellidoPaterno}{" "}
                                        {estudiante.apellidoMaterno || ""}
                                    </h1>
                                    <p className="text-sm sm:text-base text-primary font-bold mt-1">
                                        {estudiante.carrera.nombre}
                                    </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5">
                                        <University className="size-3.5" />
                                        {estudiante.universidad.siglas}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <MapPin className="size-3.5" />
                                        {estudiante.municipio
                                            ? `${estudiante.municipio}, ${estudiante.estado}`
                                            : "Ubicación pendiente"}
                                    </span>
                                    {estudiante.perfil_publico && (
                                        <JobyBadge tone="emerald" size="xs">
                                            <Sparkles className="size-2.5" />
                                            Perfil público
                                        </JobyBadge>
                                    )}
                                </div>

                                {/* Tags */}
                                <div className="flex flex-wrap gap-1.5">
                                    {estudiante.reubicacion !== "NO_DISPONIBLE" && (
                                        <JobyBadge tone="blue" size="xs">
                                            <Globe2 className="size-3" />
                                            Reubicación:{" "}
                                            {reubicacionLabels[estudiante.reubicacion] ||
                                                estudiante.reubicacion.replace(/_/g, " ")}
                                        </JobyBadge>
                                    )}
                                    {estudiante.tipos_contrato.map((tipo) => (
                                        <JobyBadge
                                            key={tipo}
                                            tone="teal"
                                            size="xs"
                                        >
                                            <Briefcase className="size-3" />
                                            {etiquetaContrato(tipo)}
                                        </JobyBadge>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* CTAs */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Link href="/perfil/editar/paso-1">
                                <JobyButton
                                    variant="primary"
                                    size="default"
                                    leftIcon={<Edit3 className="size-4" />}
                                >
                                    Editar
                                </JobyButton>
                            </Link>
                            <Link href="/configuracion">
                                <JobyButton
                                    variant="outline"
                                    size="default"
                                    leftIcon={<Settings className="size-4" />}
                                >
                                    Configuración
                                </JobyButton>
                            </Link>
                        </div>
                    </div>

                    {/* Stats grid */}
                    <JobyResponsiveCardGrid
                        cols={acreditacionesDisponibles ? 4 : 3}
                        gap="default"
                        className={acreditacionesDisponibles ? "mt-6 sm:mt-8" : "mt-6 sm:mt-8 sm:grid-cols-3 md:grid-cols-3"}
                    >
                        <JobyStat
                            tone="teal"
                            label="Trayectoria"
                            value={trayectoriaCount}
                            icon={<Briefcase className="size-3.5" />}
                            helper="Empleos externos"
                        />
                        {acreditacionesDisponibles && (
                            <JobyStat
                                tone="emerald"
                                label="Insignias"
                                value={insigniaCount}
                                icon={<Sparkles className="size-3.5" />}
                                helper="Verificadas Joby"
                            />
                        )}
                        <JobyStat
                            tone="blue"
                            label="Habilidades"
                            value={habilidadesCount}
                            icon={<Wrench className="size-3.5" />}
                            helper="Técnicas y blandas"
                        />
                        <JobyStat
                            tone="amber"
                            label="Idiomas"
                            value={idiomasCount}
                            icon={<Languages className="size-3.5" />}
                            helper="Registrados"
                        />
                    </JobyResponsiveCardGrid>

                    {/* Progreso */}
                    <div className="mt-6 p-4 bg-card/70 backdrop-blur-sm rounded-2xl border border-border/60">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                                <Sparkles className="size-3.5 text-primary" />
                                <span className="text-xs font-bold text-foreground">
                                    Fortaleza del perfil
                                </span>
                            </div>
                            <span className="text-sm font-extrabold text-primary">
                                {progreso.progreso}%
                            </span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full transition-all duration-700 ease-out"
                                style={{ width: `${progreso.progreso}%` }}
                            />
                        </div>
                        {progreso.progreso < 100 && progreso.faltantes.length > 0 && (
                            <p className="text-[10px] text-muted-foreground mt-2">
                                Te faltan{" "}
                                <span className="font-bold text-foreground">
                                    {progreso.faltantes.length}
                                </span>{" "}
                                paso
                                {progreso.faltantes.length !== 1 ? "s" : ""} para
                                llegar al 100%:{" "}
                                <span className="text-foreground">
                                    {progreso.faltantes.join(" · ")}
                                </span>
                            </p>
                        )}
                        {progreso.progreso >= 100 && (
                            <p className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-2 font-bold flex items-center gap-1">
                                <Sparkles className="size-2.5" />
                                ¡Tu perfil está completo! Las empresas ya pueden verte al 100%.
                            </p>
                        )}
                    </div>
                </div>
            </JobyCard>

            {/* ============================================================ */}
            {/* GRID PRINCIPAL                                                 */}
            {/* ============================================================ */}
            {/* La columna derecha tiene ancho fijo solo en pantallas grandes: con un ancho proporcional quedaba de ~200 px
                entre 1024 y 1279 px y su texto se partía palabra por palabra. Debajo de xl va abajo, a todo el ancho. */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_22rem] gap-5 items-start">
                {/* Columna izquierda: Experiencias */}
                <div className="min-w-0 space-y-5 xl:sticky xl:top-6 self-start">
                    <SeccionExperiencias
                        experienciasIniciales={experienciasAcreditadas as unknown as Parameters<typeof SeccionExperiencias>[0]["experienciasIniciales"]}
                        estadiasJobyIniciales={estadiasJoby as unknown as Parameters<typeof SeccionExperiencias>[0]["estadiasJobyIniciales"]}
                        empresasDisponibles={empresasDisponibles as EmpresaDisponible[]}
                        testimoniosDisponibles={estaEncendido("testimonios")}
                        comunidadDisponible={estaEncendido("comunidad")}
                        acreditacionesDisponibles={acreditacionesDisponibles}
                    />

                    <JobyCard variant="default" padding="default">
                        <ListaProyectos proyectos={estudiante.proyectos as unknown as Parameters<typeof ListaProyectos>[0]["proyectos"]} />
                    </JobyCard>

                    <JobyCard variant="default" padding="default">
                        <ListaEducacion
                            educacion={estudiante.educacion_extra as unknown as Parameters<typeof ListaEducacion>[0]["educacion"]}
                        />
                    </JobyCard>
                </div>

                {/* Columna derecha: Sidebar */}
                <div className="min-w-0 space-y-5 xl:sticky xl:top-6 self-start">
                    {/* Habilidades + Idiomas */}
                    <JobyCard variant="default" padding="default">
                        <div className="flex items-center justify-between mb-4">
                            <Link
                                href="/perfil/editar/paso-2"
                                className="group flex items-center gap-2"
                            >
                                <h3 className="font-extrabold text-foreground group-hover:text-primary transition-colors">
                                    Habilidades
                                </h3>
                                <Edit3 className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                            </Link>
                            <JobyBadge tone="blue" size="xs">
                                {habilidadesCount}
                            </JobyBadge>
                        </div>
                        {estudiante.habilidades.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                                {estudiante.habilidades.map((hab, idx) => (
                                    <JobyBadge key={idx} tone="stone" size="sm">
                                        <Wrench className="size-2.5" /> {hab}
                                    </JobyBadge>
                                ))}
                            </div>
                        ) : (
                            <Link
                                href="/perfil/editar/paso-2"
                                className="text-sm text-primary hover:underline"
                            >
                                + Añadir herramientas
                            </Link>
                        )}

                        <div className="border-t border-border my-5" />

                        <div className="flex items-center justify-between mb-4">
                            <Link
                                href="/perfil/editar/paso-2"
                                className="group flex items-center gap-2"
                            >
                                <h3 className="font-extrabold text-foreground group-hover:text-primary transition-colors">
                                    Idiomas
                                </h3>
                                <Edit3 className="size-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                            </Link>
                            <JobyBadge tone="amber" size="xs">
                                {idiomasCount}
                            </JobyBadge>
                        </div>
                        {estudiante.idiomas.length > 0 ? (
                            <div className="space-y-2">
                                {estudiante.idiomas.map((idioma, idx) => (
                                    <div
                                        key={idx}
                                        className="flex items-center gap-2 text-sm text-foreground"
                                    >
                                        <Languages className="size-3.5 text-primary shrink-0" />
                                        <span>{idioma}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <Link
                                href="/perfil/editar/paso-2"
                                className="text-sm text-primary hover:underline"
                            >
                                + Añadir idiomas
                            </Link>
                        )}
                    </JobyCard>

                    {/* CV Principal */}
                    <JobyCard variant="default" padding="default">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <FileText className="size-4 text-primary" />
                                <h3 className="font-extrabold text-foreground">
                                    Currículum Principal
                                </h3>
                            </div>
                            {estudiante.cvArchivoId !== null && (
                                <JobyBadge tone="emerald" size="xs">
                                    Subido
                                </JobyBadge>
                            )}
                        </div>
                        <GestionCV cvUrl={estudiante.cvArchivoId ? URL_CV_PERFIL : null} cvIaDisponible={estaEncendido("cvIa")} acreditacionesDisponibles={acreditacionesDisponibles} />
                    </JobyCard>

                    {/* Compartir Perfil */}
                    <CompartirPerfil
                        enlace={enlacePerfilPublico(estudiante.id)}
                        publicoInicial={estudiante.perfil_publico}
                        compartirExperienciaInicial={estudiante.compartir_experiencia}
                        compartirProyectosInicial={estudiante.compartir_proyectos}
                        compartirHabilidadesInicial={estudiante.compartir_habilidades}
                        compartirIdiomasInicial={estudiante.compartir_idiomas}
                        compartirEducacionInicial={estudiante.compartir_educacion}
                        compartirCvInicial={estudiante.compartir_cv}
                    />
                </div>
            </div>
        </div>
    );
}
