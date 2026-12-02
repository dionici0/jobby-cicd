import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import {
    MapPin,
    Clock,
    Building2,
    Calendar,
    Search,
    Briefcase,
    ChevronRight,
    AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { urlPerfilPublicoVacante } from "@/lib/vacanteUrls";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { calcularProgresoEstudiante } from "@/lib/perfilEstudiante";
import { obtenerEstudianteYSincronizarHito } from "@/lib/syncPerfilEstudiante";
import BienvenidaPerfilCompleto from "./BienvenidaPerfilCompleto";
import FiltrosVacantes from "./FiltrosVacantes";
import { obtenerRecomendacionesExplicablesAction } from "@/actions/vacantes/recomendaciones";
import RecomendacionesExplicablesWidget from "@/components/vacantes/RecomendacionesExplicablesWidget";
import { etiquetaContrato, etiquetaModalidad } from "@/lib/etiquetasVacante";
import { urlImagenEmpresa } from "@/lib/imagenes/imagenesEmpresa";

// FASE 2: Forzar Datos Frescos (Anti-Stale Cache)
export const dynamic = 'force-dynamic';

// Helper local para fecha relativa (evita dependencias extra)
function calcularTiempoRelativo(fecha: Date) {
    const ahora = new Date();
    const diferenciaMs = ahora.getTime() - fecha.getTime();
    const segundos = Math.floor(diferenciaMs / 1000);
    const minutos = Math.floor(segundos / 60);
    const horas = Math.floor(minutos / 60);
    const dias = Math.floor(horas / 24);

    if (dias > 0) return `Hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
    if (horas > 0) return `Hace ${horas} ${horas === 1 ? 'hora' : 'horas'}`;
    if (minutos > 0) return `Hace ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'}`;
    return 'Recién publicado';
}

export default async function InicioPage(props: { searchParams?: Promise<{ [key: string]: string | string[] | undefined }> | { [key: string]: string | string[] | undefined } }) {
    const session = await getSession();

    // Resolver searchParams de forma segura (compatible con Next.js 14 y 15)
    const resolvedSearchParams = await props.searchParams;
    const q = typeof resolvedSearchParams?.q === "string" ? resolvedSearchParams.q : "";
    const modalidad = typeof resolvedSearchParams?.modalidad === "string" ? resolvedSearchParams.modalidad : "";
    const contrato = typeof resolvedSearchParams?.contrato === "string" ? resolvedSearchParams.contrato : "";
    let ubicacionSugerida = "tu zona";
    let perfilCompletado = false;
    let progreso = 0;
    let faltantesAlerta: string[] = [];
    let estudianteId: number | null = null;

    if (session) {
        const resultado = await obtenerEstudianteYSincronizarHito(session.userId);
        if (resultado?.estudiante) {
            const estudiante = resultado.estudiante;
            estudianteId = estudiante.id;
            perfilCompletado = !!estudiante.perfil_completado_at;
            if (estudiante.municipio) {
                ubicacionSugerida = estudiante.municipio;
            }
            const calculo = calcularProgresoEstudiante(estudiante);
            progreso = calculo.progreso;
            faltantesAlerta = calculo.faltantesAlerta;
        }
    }

    // Construir consulta dinámica
    // RN-VAC-04 + RN-GEN-05: abiertas, vigentes y de empresas aprobadas con la cuenta activa.
    const whereClause: any = {
        AND: [
            filtroVacanteVisibleParaEstudiantes()
        ]
    };

    if (q) {
        whereClause.AND.push({
            OR: [
                // Sin distinguir mayúsculas, como el catálogo público
                { titulo: { contains: q, mode: "insensitive" } },
                { empresa: { nombre_comercial: { contains: q, mode: "insensitive" } } }
            ]
        });
    }

    if (modalidad) {
        whereClause.modalidad = modalidad;
    }

    if (contrato) {
        whereClause.tipo_contrato = contrato;
    }

    // FASE 1: Consulta Prisma Blindada (Anti Over-fetching & Zero Trust)
    const vacantesLeidas = await prisma.vacante.findMany({
        take: 30, // Anti-DoS
        where: whereClause,
        select: {
            id: true,
            titulo: true,
            municipio: true,
            estado: true,
            modalidad: true,
            tipo_contrato: true,
            createdAt: true,
            empresa: {
                select: {
                    id: true,
                    nombre_comercial: true,
                    logo_url: true
                }
            }
        },
        orderBy: {
            createdAt: "desc"
        }
    });

    // HZ-133: el logo va por su dirección, no dentro del HTML
    const vacantes = vacantesLeidas.map((v) => ({
        ...v, empresa: { ...v.empresa, logo_url: urlImagenEmpresa(v.empresa.id, "logo", v.empresa.logo_url) },
    }));

    const recRes = await obtenerRecomendacionesExplicablesAction();

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-6xl mx-auto space-y-8">

            {perfilCompletado && estudianteId && (
                <BienvenidaPerfilCompleto estudianteId={estudianteId} />
            )}

            {/* Banner: perfil incompleto (antes del hito) */}
            {!perfilCompletado && progreso < 100 && (
                <div className="mb-8 bg-gradient-to-r from-card to-muted border border-border rounded-2xl p-6 flex flex-col sm:flex-row gap-4 items-start shadow-sm">
                    <div className="w-12 h-12 bg-muted rounded-xl flex items-center justify-center shrink-0">
                        <Clock className="w-6 h-6 text-muted-foreground" />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-foreground text-lg">Completa tu perfil</h3>
                        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                            Un perfil completo te ayuda a destacar ante las empresas. Llévalo al <b className="text-foreground">100%</b> para desbloquear tu mejor presentación profesional.
                        </p>
                        <div className="flex flex-wrap gap-3 mt-4">
                            <Link
                                href="/perfil/editar/paso-1"
                                className="inline-flex items-center px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-medium rounded-xl transition-colors shadow-sm"
                            >
                                Completar perfil ({progreso}%)
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {/* Banner: hito alcanzado pero falta información */}
            {perfilCompletado && faltantesAlerta.length > 0 && (
                <div className="mb-8 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-6 flex flex-col sm:flex-row gap-4 items-start shadow-sm">
                    <div className="w-12 h-12 bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-xl flex items-center justify-center shrink-0">
                        <AlertTriangle className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                        <h3 className="font-bold text-foreground text-lg">Tu perfil necesita atención</h3>
                        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                            Completaste tu perfil, pero falta información importante para las empresas:
                        </p>
                        <ul className="text-sm text-destructive list-none mt-2 space-y-0.5">
                            {faltantesAlerta.map((falta, i) => (
                                <li key={i} className="flex items-start gap-1.5">
                                    <span className="text-destructive">•</span>
                                    <span>{falta}</span>
                                </li>
                            ))}
                        </ul>
                        <Link
                            href="/perfil/editar/paso-1"
                            className="inline-flex items-center px-4 py-2 mt-4 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-xl transition-colors shadow-sm"
                        >
                            Actualizar mi perfil
                        </Link>
                    </div>
                </div>
            )}

            {/* Header de Sección */}
            <div className="mb-8">
                <h1 className="text-3xl font-black text-foreground mb-2 tracking-tight flex items-center gap-3">
                    <Search className="w-8 h-8 text-primary" />
                    Buscar Vacantes
                </h1>
                <p className="text-muted-foreground font-medium">
                    Oportunidades recomendadas para ti cerca de <span className="text-primary font-bold underline decoration-primary/30 underline-offset-4">{ubicacionSugerida}</span>.
                </p>
            </div>

            <FiltrosVacantes />

            {/* Recomendaciones Explicables (Fase 5) */}
            {recRes.success && recRes.recomendaciones && recRes.recomendaciones.length > 0 && (
                <RecomendacionesExplicablesWidget recomendaciones={recRes.recomendaciones} />
            )}

            {/* FASE 3: Renderizado UI Dinámico */}
            {vacantes && vacantes.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6 pb-12">
                    {vacantes.map((v) => (
                        <div key={v.id} className="bg-card p-6 rounded-[24px] border border-border shadow-sm hover:shadow-xl hover:border-primary/30 transition-all duration-300 group relative overflow-hidden">
                            {/* Decoración de fondo */}
                            <div className="absolute -right-4 -top-4 w-24 h-24 bg-primary/[0.04] rounded-full blur-2xl group-hover:bg-primary/[0.08] transition-colors"></div>

                            <div className="relative z-10">
                                <div className="flex justify-between items-start mb-5">
                                    <div className="flex gap-2">
                                        <span className={cn(
                                            "px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider",
                                            v.tipo_contrato === 'ESTADIA' ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/30' :
                                            v.tipo_contrato === 'MEDIO_TIEMPO' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30' :
                                            'bg-primary/10 text-primary border border-primary/30'
                                        )}>
                                            {etiquetaContrato(v.tipo_contrato)}
                                        </span>
                                        <span className="px-3 py-1 bg-muted text-muted-foreground border border-border rounded-lg text-[10px] font-bold uppercase tracking-wider">
                                            {etiquetaModalidad(v.modalidad)}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1 text-[11px] font-bold text-muted-foreground">
                                        <Clock className="w-3 h-3" />
                                        {calcularTiempoRelativo(new Date(v.createdAt))}
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 mb-4">
                                    {/* Logo de Empresa */}
                                    <div className="w-12 h-12 bg-muted rounded-xl flex items-center justify-center border border-border shrink-0 overflow-hidden">
                                        {v.empresa.logo_url ? (
                                            <img src={v.empresa.logo_url} alt={v.empresa.nombre_comercial} className="w-full h-full object-cover" />
                                        ) : (
                                            <Building2 className="w-6 h-6 text-muted-foreground/50" />
                                        )}
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-black text-foreground leading-tight group-hover:text-primary transition-colors">
                                            {v.titulo}
                                        </h3>
                                        <p className="text-sm font-bold text-muted-foreground">{v.empresa.nombre_comercial}</p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-muted-foreground mt-4 pt-4 border-t border-border/60">
                                    <div className="flex items-center gap-1.5">
                                        <MapPin className="w-4 h-4 text-primary" />
                                        {v.municipio}, {v.estado}
                                    </div>
                                    <div className="flex items-center gap-1.5 ml-auto">
                                        <Calendar className="w-4 h-4 text-primary" />
                                        Publicado recientemente
                                    </div>
                                </div>

                                <div className="mt-6">
                                    <Link
                                        href={urlPerfilPublicoVacante(v.empresa.id, v.id)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full py-3.5 bg-foreground text-background hover:bg-primary hover:text-primary-foreground font-black rounded-2xl transition-all shadow-lg shadow-foreground/10 hover:shadow-primary/30 flex items-center justify-center gap-2 group/btn"
                                    >
                                        Postularme ahora
                                        <ChevronRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                                    </Link>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                /* Empty State: Requisito de Diseño */
                <div className="flex flex-col items-center justify-center py-20 px-4 bg-card rounded-[32px] border-2 border-dashed border-border text-center animate-in fade-in zoom-in duration-700">
                    <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6">
                        <Briefcase className="w-10 h-10 text-primary opacity-50" />
                    </div>
                    <h3 className="text-xl font-black text-foreground mb-2">Sin vacantes por el momento</h3>
                    <p className="text-muted-foreground max-w-sm font-medium">
                        Por el momento no hay vacantes disponibles. Nuestro equipo está validando nuevas oportunidades para ti.
                    </p>
                    <button className="mt-8 px-6 py-2 bg-primary text-primary-foreground font-bold rounded-xl text-sm shadow-lg shadow-primary/20 hover:bg-primary/90 transition-colors">
                        Notificarme de nuevas vacantes
                    </button>
                </div>
            )}
        </div>
    );
}