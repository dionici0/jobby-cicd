"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/hooks/useScrollLock";
import {
    X,
    Briefcase,
    Building2,
    Calendar,
    Sparkles,
    Check,
    Loader2,
    AlertCircle,
    FileText
} from "lucide-react";
import { crearExperienciaAction, editarExperienciaAction } from "@/actions/experiencias/gestion";
import { TipoExperiencia } from "@prisma/client";
import { fechaGuardadaComoCalendario } from "@/lib/fechasChetumal";

interface EmpresaMin {
    id: number;
    nombre_comercial: string;
    logo_url?: string | null;
}

interface ModalExperienciaProps {
    isOpen: boolean;
    onClose: () => void;
    onGuardadoExitoso: () => void;
    experienciaAEditar?: any | null;
    empresasDisponibles?: EmpresaMin[];
}

export function ModalExperiencia({
    isOpen,
    onClose,
    onGuardadoExitoso,
    experienciaAEditar
}: ModalExperienciaProps) {
    const esEdicion = !!experienciaAEditar;

    const [tipo, setTipo] = useState<TipoExperiencia>("EMPLEO_FORMAL");
    const [empresaNombreExterno, setEmpresaNombreExterno] = useState("");
    const [puestoFuncion, setPuestoFuncion] = useState("");
    const [fechaInicio, setFechaInicio] = useState("");
    const [fechaFin, setFechaFin] = useState("");
    const [esActual, setEsActual] = useState(false);
    const [actividades, setActividades] = useState("");
    const [habilidadesTexto, setHabilidadesTexto] = useState("");
    const [aportacionLogro, setAportacionLogro] = useState("");
    const [archivoEvidenciaUrl, setArchivoEvidenciaUrl] = useState("");

    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (experienciaAEditar) {
            setTipo(experienciaAEditar.tipo || "EMPLEO_FORMAL");
            // RN-GEN-05: el nombre de una empresa que ya no se muestra no se copia al editar.
            setEmpresaNombreExterno(
                experienciaAEditar.empresaNombreExterno ||
                (experienciaAEditar.empresa?.disponible === false ? "" : experienciaAEditar.empresa?.nombre_comercial) ||
                ""
            );
            setPuestoFuncion(experienciaAEditar.puestoFuncion || "");
            setFechaInicio(experienciaAEditar.fechaInicio ? fechaGuardadaComoCalendario(experienciaAEditar.fechaInicio) : "");
            setFechaFin(experienciaAEditar.fechaFin ? fechaGuardadaComoCalendario(experienciaAEditar.fechaFin) : "");
            setEsActual(experienciaAEditar.esActual || false);
            setActividades(experienciaAEditar.actividades || "");
            setHabilidadesTexto(Array.isArray(experienciaAEditar.habilidades) ? experienciaAEditar.habilidades.join(", ") : "");
            setAportacionLogro(experienciaAEditar.aportacionLogro || "");
            setArchivoEvidenciaUrl(experienciaAEditar.archivoEvidenciaUrl || "");
        } else {
            // Reset
            setTipo("EMPLEO_FORMAL");
            setEmpresaNombreExterno("");
            setPuestoFuncion("");
            setFechaInicio("");
            setFechaFin("");
            setEsActual(false);
            setActividades("");
            setHabilidadesTexto("");
            setAportacionLogro("");
            setArchivoEvidenciaUrl("");
        }
        setError(null);
    }, [experienciaAEditar, isOpen]);

    const [mounted, setMounted] = useState(false);
    useEffect(() => {
        setMounted(true);
    }, []);

    useScrollLock(isOpen);

    if (!isOpen || !mounted) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        const puestoLimpio = puestoFuncion.trim();
        if (!puestoLimpio || puestoLimpio.length < 3) {
            setError("Ingresa el puesto, rol o función desempeñada (mínimo 3 caracteres).");
            return;
        }

        const empresaLimpia = empresaNombreExterno.trim();
        if (!empresaLimpia || empresaLimpia.length < 2) {
            setError("Escribe el nombre de la empresa u organización externa.");
            return;
        }

        if (!fechaInicio) {
            setError("Indica la fecha de inicio.");
            return;
        }

        if (!esActual && !fechaFin) {
            setError("Indica la fecha de conclusión o marca la casilla 'Actualmente en esta posición'.");
            return;
        }

        setGuardando(true);

        const habilidadesArray = habilidadesTexto
            .split(",")
            .map(h => h.trim())
            .filter(Boolean);

        try {
            if (esEdicion) {
                const res = await editarExperienciaAction({
                    experienciaId: experienciaAEditar.id,
                    tipo,
                    puestoFuncion: puestoLimpio,
                    empresaId: null, // Siempre externo para esta captura
                    empresaNombreExterno: empresaLimpia,
                    fechaInicio,
                    fechaFin: esActual ? null : fechaFin,
                    esActual,
                    actividades: actividades.trim() || null,
                    habilidades: habilidadesArray,
                    aportacionLogro: aportacionLogro.trim() || null,
                    archivoEvidenciaUrl: archivoEvidenciaUrl.trim() || null
                });

                if (res.success) {
                    onGuardadoExitoso();
                    onClose();
                } else {
                    setError(res.error || "No se pudo actualizar la experiencia.");
                }
            } else {
                const res = await crearExperienciaAction({
                    tipo,
                    puestoFuncion: puestoLimpio,
                    empresaId: null, // Siempre externo para esta captura
                    empresaNombreExterno: empresaLimpia,
                    fechaInicio,
                    fechaFin: esActual ? null : fechaFin,
                    esActual,
                    actividades: actividades.trim() || null,
                    habilidades: habilidadesArray,
                    aportacionLogro: aportacionLogro.trim() || null,
                    archivoEvidenciaUrl: archivoEvidenciaUrl.trim() || null
                });

                if (res.success) {
                    onGuardadoExitoso();
                    onClose();
                } else {
                    setError(res.error || "No se pudo registrar la experiencia.");
                }
            }
        } catch (err) {
            setError("Error inesperado al procesar la experiencia laboral.");
        } finally {
            setGuardando(false);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 my-8">
                {/* Cabecera */}
                <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-5">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center font-bold">
                            <Briefcase className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-900">
                                {esEdicion ? "Editar Experiencia" : "Registrar Experiencia"}
                            </h3>
                            <p className="text-xs text-gray-500">
                                Agrega cualquier empleo, práctica, voluntariado o proyecto a tu trayectoria profesional.
                            </p>
                        </div>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Error feedback */}
                {error && (
                    <div className="mb-4 p-3 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                    {/* Empresa Externa */}
                    <div>
                        <label className="font-bold text-gray-700 block mb-1">Empresa u Organización *</label>
                        <div className="relative">
                            <Building2 className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                            <input
                                type="text"
                                placeholder="Ej: Grupo Walmart, Despacho Rodríguez & Asoc., Freelance, etc."
                                value={empresaNombreExterno}
                                onChange={e => setEmpresaNombreExterno(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-200"
                            />
                        </div>
                    </div>

                    {/* Puesto o Función */}
                    <div>
                        <label className="font-bold text-gray-700 block mb-1">Puesto o Función Desempeñada *</label>
                        <input
                            type="text"
                            placeholder="Ej: Desarrollador Frontend Trainee, Asistente de Operaciones, etc."
                            value={puestoFuncion}
                            onChange={e => setPuestoFuncion(e.target.value)}
                            maxLength={140}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-200"
                        />
                    </div>

                    {/* Tipo de Experiencia */}
                    <div>
                        <label className="font-bold text-gray-700 block mb-1">Tipo de Experiencia</label>
                        <select
                            value={tipo}
                            onChange={e => setTipo(e.target.value as TipoExperiencia)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-200"
                        >
                            <option value="EMPLEO_FORMAL">Empleo Formal / Contratación</option>
                            <option value="ESTADIA_PRACTICAS">Estadía / Prácticas Externas</option>
                            <option value="SERVICIO_SOCIAL">Servicio Social</option>
                            <option value="PROYECTO_INTEGRADOR">Proyecto Independiente / Académico</option>
                            <option value="OTRO">Otro tipo de experiencia</option>
                        </select>
                    </div>

                    {/* Fechas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="font-bold text-gray-700 block mb-1">Fecha de Inicio *</label>
                            <input
                                type="date"
                                value={fechaInicio}
                                onChange={e => setFechaInicio(e.target.value)}
                                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500"
                            />
                        </div>

                        <div>
                            <label className="font-bold text-gray-700 block mb-1">Fecha de Fin</label>
                            <input
                                type="date"
                                disabled={esActual}
                                value={fechaFin}
                                onChange={e => setFechaFin(e.target.value)}
                                className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 disabled:opacity-40"
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            id="esActualCheck"
                            checked={esActual}
                            onChange={e => setEsActual(e.target.checked)}
                            className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                        />
                        <label htmlFor="esActualCheck" className="text-gray-700 font-medium cursor-pointer">
                            Actualmente me encuentro desempeñando esta posición
                        </label>
                    </div>

                    {/* Aportación Concreta o Logro */}
                    <div>
                        <label className="font-bold text-gray-700 block mb-1">
                            Aportación Concreta o Logro Principal (Opcional)
                        </label>
                        <textarea
                            rows={3}
                            placeholder="Ej: Apoyé en la implementación del nuevo sistema de inventario y optimicé el tiempo de registro en un 20%..."
                            value={aportacionLogro}
                            onChange={e => setAportacionLogro(e.target.value)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500 resize-none"
                        />
                    </div>

                    {/* Habilidades aplicadas */}
                    <div>
                        <label className="font-bold text-gray-700 block mb-1">Habilidades Aplicadas (separadas por coma)</label>
                        <input
                            type="text"
                            placeholder="Ej: Excel Avanzado, Atención al cliente, JavaScript, Organización"
                            value={habilidadesTexto}
                            onChange={e => setHabilidadesTexto(e.target.value)}
                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-teal-500"
                        />
                    </div>

                    {/* Acciones */}
                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={guardando}
                            className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl font-bold"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={guardando}
                            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl flex items-center gap-2 shadow-md shadow-teal-700/20 disabled:opacity-60 transition-all"
                        >
                            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            {esEdicion ? "Guardar Cambios" : "Registrar Experiencia"}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}
