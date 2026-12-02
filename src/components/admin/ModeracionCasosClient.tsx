"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Building2, FileText, GraduationCap, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { resolverReporteAction } from "@/actions/comunidad/moderacion";
import type { CasoModeracion } from "@/lib/comunidad/casosModeracion";
import {
    descripcionMedida,
    DESTINO_REPORTADO,
    ESTATUS_EN_REVISION,
    ETIQUETA_DESTINO_REPORTE,
    ETIQUETA_ESTATUS_REPORTE,
    ETIQUETA_MEDIDA,
    ETIQUETA_TIPO_REPORTE,
    SUSPENSION_YA_APLICADA,
    type MedidaVigente,
} from "@/lib/comunidad/medidasModeracion";
import type { EstadoAutor } from "@/lib/comunidad/autorReporte";
import { formatearInstante } from "@/lib/fechasChetumal";
import { cn } from "@/lib/utils";

interface Props {
    casos: CasoModeracion[];
    /** `?reporte=` del aviso de la campana: ese caso se abre primero. */
    casoInicialId: number | null;
}

type Filtro = "TODOS" | "EN_REVISION" | "RESUELTO_SANCIONADO" | "DESCARTADO";

const FILTROS: { valor: Filtro; etiqueta: string }[] = [
    { valor: "TODOS", etiqueta: "Todos" },
    { valor: "EN_REVISION", etiqueta: "Pendientes" },
    { valor: "RESUELTO_SANCIONADO", etiqueta: "Con medida" },
    { valor: "DESCARTADO", etiqueta: "Descartados" },
];

const ETIQUETA_ESTADO_AUTOR: Record<EstadoAutor, string> = {
    ACTIVA: "Cuenta activa",
    SUSPENDIDA: "Empresa suspendida",
    DESACTIVADA: "Cuenta desactivada",
    OTRA: "Cuenta no disponible",
};

const enRevision = (caso: CasoModeracion) => ESTATUS_EN_REVISION.includes(caso.estatus);

function pasaFiltro(caso: CasoModeracion, filtro: Filtro) {
    if (filtro === "TODOS") return true;
    if (filtro === "EN_REVISION") return enRevision(caso);
    return caso.estatus === filtro;
}

function colorEstatus(caso: CasoModeracion) {
    if (enRevision(caso)) return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
    if (caso.estatus === "RESUELTO_SANCIONADO") return "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300";
    return "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400";
}

/**
 * DEC-096: la bandeja de moderación. Los datos vienen del servidor y, al resolver, se vuelven a pedir
 * (`router.refresh()`), así el contador del menú y los reportes previos del autor quedan al día.
 */
export default function ModeracionCasosClient({ casos, casoInicialId }: Props) {
    const router = useRouter();
    const [filtro, setFiltro] = useState<Filtro>("TODOS");
    const [seleccionadoId, setSeleccionadoId] = useState<number | null>(casoInicialId ?? casos[0]?.id ?? null);
    const [medida, setMedida] = useState<MedidaVigente | null>(null);
    const [motivo, setMotivo] = useState("");
    const [pendiente, iniciar] = useTransition();

    const visibles = casos.filter((caso) => pasaFiltro(caso, filtro));
    const caso = casos.find((c) => c.id === seleccionadoId) ?? null;

    function seleccionar(id: number) {
        setSeleccionadoId(id);
        setMedida(null);
        setMotivo("");
    }

    function resolver(e: React.FormEvent) {
        e.preventDefault();
        if (!caso || !medida) return;
        iniciar(async () => {
            const res = await resolverReporteAction({ reporteId: caso.id, accion: medida, motivo: motivo.trim() });
            if ("error" in res && res.error) {
                toast.error(res.error);
                return;
            }
            toast.success(res.mensaje);
            setMedida(null);
            setMotivo("");
            router.refresh();
        });
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section aria-label="Reportes" className="lg:col-span-5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
                    <h2 className="font-semibold text-stone-900 dark:text-stone-100 text-sm">Reportes ({visibles.length})</h2>
                    <select
                        aria-label="Filtrar por estatus"
                        value={filtro}
                        onChange={(e) => setFiltro(e.target.value as Filtro)}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-stone-700 dark:text-stone-300"
                    >
                        {FILTROS.map((f) => <option key={f.valor} value={f.valor}>{f.etiqueta}</option>)}
                    </select>
                </div>

                <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                    {visibles.length === 0 ? (
                        <p className="py-12 text-center text-stone-400 text-xs">No hay reportes en esta categoría.</p>
                    ) : visibles.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            aria-pressed={c.id === seleccionadoId}
                            onClick={() => seleccionar(c.id)}
                            className={cn(
                                "w-full text-left p-3.5 rounded-xl border transition-all",
                                c.id === seleccionadoId
                                    ? "border-teal-500 bg-teal-50/60 dark:bg-teal-950/40 shadow-sm"
                                    : "border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800/60",
                            )}
                        >
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="text-[11px] font-bold text-stone-900 dark:text-stone-100">
                                    #{c.id} · {ETIQUETA_TIPO_REPORTE[c.tipo]}
                                </span>
                                <span className={cn("text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0", colorEstatus(c))}>
                                    {ETIQUETA_ESTATUS_REPORTE[c.estatus]}
                                </span>
                            </div>
                            <p className="text-xs text-stone-600 dark:text-stone-400 line-clamp-2">
                                {c.evidencia?.contenidoTexto ?? "Sin evidencia."}
                            </p>
                            <div className="flex items-center gap-2 mt-2 text-[10px] text-stone-400">
                                <span>{ETIQUETA_DESTINO_REPORTE[c.tipoDestino]}</span>
                                {c.autor && <><span aria-hidden>•</span><span>{c.autor.nombre}</span></>}
                                <span aria-hidden>•</span>
                                <span>{formatearInstante(c.createdAt, "numerica")}</span>
                            </div>
                        </button>
                    ))}
                </div>
            </section>

            <section aria-label="Caso" className="lg:col-span-7 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-6">
                {!caso ? (
                    <p className="py-20 text-center text-stone-400 text-xs">Selecciona un reporte para ver su evidencia y resolverlo.</p>
                ) : (
                    <>
                        <div className="flex items-start justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-4">
                            <div>
                                <span className="text-xs text-stone-400 uppercase tracking-wider font-semibold">
                                    {DESTINO_REPORTADO[caso.tipoDestino]}
                                </span>
                                <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                                    Caso #{caso.id} · {ETIQUETA_TIPO_REPORTE[caso.tipo]}
                                </h2>
                            </div>
                            <span className={cn("text-xs font-semibold px-3 py-1 rounded-lg shrink-0", colorEstatus(caso))}>
                                {ETIQUETA_ESTATUS_REPORTE[caso.estatus]}
                            </span>
                        </div>

                        <div className="bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-300">
                                <FileText className="w-4 h-4 text-teal-600" aria-hidden />
                                <span>Lo que se reportó, tal como estaba</span>
                            </div>
                            {caso.evidencia ? (
                                <>
                                    <p className="p-3 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg text-xs text-stone-800 dark:text-stone-200 whitespace-pre-wrap">
                                        {caso.evidencia.contenidoTexto}
                                    </p>
                                    <p className="text-[11px] text-stone-400">Guardado el {formatearInstante(caso.evidencia.capturadoEnServidorAt, "fechaHora")}</p>
                                </>
                            ) : (
                                <p className="text-xs text-stone-400">No hay evidencia guardada.</p>
                            )}
                        </div>

                        {caso.motivoExplicacion && (
                            <div className="space-y-1">
                                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">Lo que escribió quien reportó:</span>
                                <p className="text-xs text-stone-600 dark:text-stone-400 italic bg-amber-50/50 dark:bg-amber-950/20 p-3 rounded-lg border border-amber-200/50">
                                    «{caso.motivoExplicacion}»
                                </p>
                            </div>
                        )}

                        <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 space-y-1.5">
                            <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">Autor</span>
                            {caso.autor ? (
                                <>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {caso.autor.tipo === "EMPRESA"
                                            ? <Building2 className="w-4 h-4 text-violet-600" aria-hidden />
                                            : <GraduationCap className="w-4 h-4 text-teal-600" aria-hidden />}
                                        <span className="text-sm font-bold text-stone-900 dark:text-stone-100">{caso.autor.nombre}</span>
                                        <span className="text-[11px] text-stone-500">{caso.autor.tipo === "EMPRESA" ? "Empresa" : "Estudiante"}</span>
                                        <span className={cn(
                                            "text-[10px] font-semibold px-2 py-0.5 rounded-full",
                                            caso.autor.estado === "ACTIVA" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700",
                                        )}>
                                            {ETIQUETA_ESTADO_AUTOR[caso.autor.estado]}
                                        </span>
                                        <Link href={caso.autor.fichaAdmin} className="text-xs font-semibold text-teal-700 hover:underline ml-auto">
                                            Ver su ficha
                                        </Link>
                                    </div>
                                    <p className="text-xs text-stone-600 dark:text-stone-400">
                                        {caso.autor.otrosReportes === 0
                                            ? "Es el primer reporte sobre este autor."
                                            : `Otros reportes sobre este autor: ${caso.autor.otrosReportes} (${caso.autor.otrosConMedida} con medida).`}
                                    </p>
                                </>
                            ) : (
                                <p className="text-xs text-stone-500">La cuenta del autor ya no existe.</p>
                            )}
                        </div>

                        {enRevision(caso) ? (
                            <form onSubmit={resolver} className="border-t border-stone-100 dark:border-stone-800 pt-4 space-y-4">
                                <fieldset className="space-y-2">
                                    <legend className="text-xs font-bold text-stone-900 dark:text-stone-100 uppercase tracking-wider mb-2">Medida</legend>
                                    {caso.medidas.map((opcion) => {
                                        const yaSuspendida = opcion === "SUSPENDER_PERFIL" && (caso.autor?.estado === "SUSPENDIDA" || caso.autor?.estado === "DESACTIVADA");
                                        return (
                                            <label
                                                key={opcion}
                                                className={cn(
                                                    "flex items-start gap-3 p-3 rounded-xl border cursor-pointer",
                                                    medida === opcion ? "border-teal-500 bg-teal-50/50 dark:bg-teal-950/30" : "border-stone-200 dark:border-stone-800",
                                                )}
                                            >
                                                <input
                                                    type="radio"
                                                    name="medida"
                                                    value={opcion}
                                                    checked={medida === opcion}
                                                    onChange={() => setMedida(opcion)}
                                                    className="mt-0.5 accent-teal-600"
                                                />
                                                <span className="space-y-0.5">
                                                    <span className="block text-xs font-semibold text-stone-900 dark:text-stone-100">{ETIQUETA_MEDIDA[opcion]}</span>
                                                    <span className="block text-[11px] text-stone-500 dark:text-stone-400 leading-snug">
                                                        {yaSuspendida ? SUSPENSION_YA_APLICADA : descripcionMedida(opcion, caso.autor?.tipo ?? null)}
                                                    </span>
                                                </span>
                                            </label>
                                        );
                                    })}
                                </fieldset>

                                {medida === "SUSPENDER_PERFIL" && (
                                    <p className="flex items-start gap-2 text-[11px] text-rose-700 bg-rose-50 dark:bg-rose-950/30 rounded-lg p-2.5">
                                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden />
                                        Es la misma acción de su ficha y se aplica en cuanto confirmes. El motivo le llega al autor.
                                    </p>
                                )}

                                <div>
                                    <label htmlFor="motivo-moderacion" className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                                        Motivo (queda en la bitácora{medida === "ADVERTENCIA" || medida === "SUSPENDER_PERFIL" ? " y le llega al autor" : ""})
                                    </label>
                                    <textarea
                                        id="motivo-moderacion"
                                        value={motivo}
                                        onChange={(e) => setMotivo(e.target.value)}
                                        rows={3}
                                        maxLength={500}
                                        placeholder="Por qué tomas esta decisión…"
                                        className="w-full px-3 py-2 text-xs rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-200 resize-none"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={pendiente || !medida || motivo.trim().length < 5}
                                    className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
                                >
                                    {pendiente ? <><Loader2 className="w-4 h-4 animate-spin" aria-hidden />Aplicando…</> : "Aplicar medida"}
                                </button>
                            </form>
                        ) : (
                            <div className="bg-stone-50 dark:bg-stone-950 p-4 rounded-xl border border-stone-200 dark:border-stone-800 space-y-3">
                                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300 block">Decisión</span>
                                {caso.eventos.map((evento) => (
                                    <div key={evento.id} className="text-xs p-3 bg-white dark:bg-stone-900 rounded-lg border border-stone-200 dark:border-stone-800 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-teal-700 dark:text-teal-400">{ETIQUETA_MEDIDA[evento.accion]}</span>
                                            <span className="text-[10px] text-stone-400">{formatearInstante(evento.createdAt, "fechaHora")}</span>
                                        </div>
                                        <p className="text-stone-600 dark:text-stone-400">Motivo: {evento.motivoResolucion}</p>
                                        <span className="text-[10px] text-stone-400 block">Por: {evento.admin}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
