"use client";

import * as React from "react";
import { Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { LARGO_MAXIMO_HABILIDAD, MAX_HABILIDADES, claveComparacion, normalizarHabilidad, sugerirHabilidades } from "@/lib/habilidades";
import TextoResaltado from "@/components/TextoResaltado";

interface SelectorHabilidadesProps {
    /** Lista actual de habilidades (controlada por el padre). */
    habilidades: string[];
    onChange: (habilidades: string[]) => void;
    /** Las sugerencias: el catálogo y las habilidades que ya usan otros perfiles y vacantes (DEC-089). */
    opciones: readonly string[];
    /** Marca el borde en rojo (validación de "al menos una habilidad o idioma"). */
    error?: boolean;
}

/**
 * Entrada de habilidades técnicas con autocompletado, límite de 15 y sin
 * duplicados. Extraído de FormularioVacante. Es controlado: el padre conserva
 * la lista (para el submit y la validación) y este componente maneja el input,
 * las sugerencias y el alta/baja.
 */
export default function SelectorHabilidades({ habilidades, onChange, opciones, error }: SelectorHabilidadesProps) {
    const [inputHabilidad, setInputHabilidad] = React.useState("");

    // Se encuentran sin importar mayúsculas, acentos, signos ni variantes («nodejs» → «Node.js», DEC-089)
    const sugerenciasFiltradas = sugerirHabilidades(inputHabilidad, opciones, habilidades);

    // Se guarda con la forma del catálogo si corresponde; si no, como se escribió (DEC-089)
    const agregarHabilidad = (texto: string) => {
        const habilidad = normalizarHabilidad(texto);
        if (!habilidad) return;
        if (habilidades.some((h) => claveComparacion(h) === claveComparacion(habilidad))) {
            setInputHabilidad("");
            return;
        }
        if (habilidades.length >= MAX_HABILIDADES) {
            toast.error(`Máximo ${MAX_HABILIDADES} habilidades.`);
            return;
        }
        onChange([...habilidades, habilidad]);
        setInputHabilidad("");
    };

    const quitarHabilidad = (index: number) => {
        onChange(habilidades.filter((_, i) => i !== index));
    };

    return (
        <div className={cn(
            "bg-gray-50 p-5 rounded-2xl border space-y-4 transition-colors",
            error ? "border-red-500 bg-red-50/10" : "border-gray-100"
        )}>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-violet-600" />
                Habilidades requeridas
            </h3>
            <div className="relative">
                <Input
                    type="text"
                    value={inputHabilidad}
                    onChange={(e) => setInputHabilidad(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault()
                            agregarHabilidad(inputHabilidad)
                        }
                    }}
                    placeholder="Ej: React, Cocina Mexicana..."
                    autoComplete="off"
                    maxLength={LARGO_MAXIMO_HABILIDAD}
                    className="pr-20"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-md">
                    {habilidades.length}/{MAX_HABILIDADES}
                </span>
                {sugerenciasFiltradas.length > 0 && (
                    <ul className="absolute z-[110] w-full bg-white border border-gray-200 shadow-lg rounded-xl mt-1 overflow-hidden">
                        {sugerenciasFiltradas.map((sug) => (
                            <li
                                key={sug}
                                onMouseDown={(e) => {
                                    e.preventDefault()
                                    agregarHabilidad(sug)
                                }}
                                className="px-4 py-2.5 text-sm text-gray-700 hover:bg-violet-50 hover:text-violet-800 cursor-pointer border-b border-gray-50 last:border-0"
                            >
                                <TextoResaltado texto={sug} buscado={inputHabilidad} className="font-semibold text-violet-800" />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <div className="flex flex-wrap gap-2 min-h-[46px] p-2 bg-white rounded-xl border border-dashed border-gray-200">
                {habilidades.length === 0 && (
                    <p className="text-xs text-gray-500 italic p-2">
                        Escribe y presiona Enter para añadir habilidades técnicas...
                    </p>
                )}
                {habilidades.map((h, i) => (
                    <span
                        key={`${h}-${i}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-50 text-violet-900 border border-violet-200 rounded-lg text-xs font-medium"
                    >
                        {h}
                        <button
                            type="button"
                            onClick={() => quitarHabilidad(i)}
                            className="text-gray-400 hover:text-red-600 transition-colors"
                            aria-label={`Quitar ${h}`}
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </span>
                ))}
            </div>
        </div>
    );
}
