"use client";

import { useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

interface Props {
    /** «comentario» o «respuesta»: el texto del botón y de la confirmación. */
    elemento: "comentario" | "respuesta";
    pendiente: boolean;
    onConfirmar: () => void;
}

/**
 * HZ-136: borrar pide confirmar ahí mismo, sin el diálogo nativo del navegador (que en la app y en celular se ve
 * fuera de lugar). Solo se muestra a quien puede borrar: el autor del comentario o el de la publicación.
 */
export default function BotonEliminarComentario({ elemento, pendiente, onConfirmar }: Props) {
    const [confirmando, setConfirmando] = useState(false);

    if (!confirmando) {
        return (
            <button
                type="button"
                onClick={() => setConfirmando(true)}
                className="text-stone-400 hover:text-red-600 p-1 transition-colors"
                title={`Eliminar ${elemento}`}
                aria-label={`Eliminar ${elemento}`}
            >
                <Trash2 className={elemento === "respuesta" ? "w-3 h-3" : "w-3.5 h-3.5"} />
            </button>
        );
    }

    return (
        <span role="group" aria-label={`¿Eliminar ${elemento}?`} className="inline-flex items-center gap-1 text-[11px]">
            <span className="text-stone-500 dark:text-stone-400">¿Eliminar?</span>
            <button
                type="button"
                disabled={pendiente}
                onClick={onConfirmar}
                className="px-1.5 py-0.5 rounded-md font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
            >
                {pendiente ? <Loader2 className="w-3 h-3 animate-spin" aria-label="Eliminando" /> : "Sí"}
            </button>
            <button
                type="button"
                disabled={pendiente}
                onClick={() => setConfirmando(false)}
                className="px-1.5 py-0.5 rounded-md text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50"
            >
                No
            </button>
        </span>
    );
}
