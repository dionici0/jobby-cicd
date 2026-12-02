import type { FechaCalendario } from "@/lib/fechasChetumal";

export const TAMANO_LOTE = 100;

/** Límite de tiempo compartido: cada trabajo deja de tomar elementos cuando se agota. */
export type Presupuesto = { agotado: () => boolean };

export function crearPresupuesto(limiteMs: number): Presupuesto {
    return { agotado: () => Date.now() >= limiteMs };
}

/** Lo que recibe cada trabajo de la tarea diaria. `hoy` es la fecha de Chetumal al empezar la corrida. */
export type ContextoTrabajo = { hoy: FechaCalendario; presupuesto: Presupuesto };

export type ResultadoTrabajo = {
    procesados: number;
    fallidos: number;
    omitidos: number;
    /** El tiempo se agotó o una consulta falló: la siguiente corrida sigue con lo pendiente. */
    incompleto: boolean;
    error?: string;
};

/** "pausado": el elemento quedó a medias por tiempo; la siguiente corrida lo retoma. */
export type ResultadoElemento = "procesado" | "omitido" | "pausado";

export function resultadoVacio(): ResultadoTrabajo {
    return { procesados: 0, fallidos: 0, omitidos: 0, incompleto: false };
}

export function registrarFalloElemento(trabajo: string, id: number, error: unknown) {
    console.error(`[tarea-diaria] ${trabajo}: falló el elemento ${id}`, error);
}

/**
 * Recorre todo lo pendiente en lotes ordenados por id, con un cursor para no volver a tomar un
 * elemento que falló en esta misma corrida. Un elemento que falla se anota y no detiene a los demás.
 */
export async function recorrerPorLotes<T extends { id: number }>(opciones: {
    trabajo: string;
    presupuesto: Presupuesto;
    buscarLote: (despuesDeId: number, tamano: number) => Promise<T[]>;
    procesar: (elemento: T) => Promise<ResultadoElemento>;
    tamanoLote?: number;
}): Promise<ResultadoTrabajo> {
    const { trabajo, presupuesto, buscarLote, procesar, tamanoLote = TAMANO_LOTE } = opciones;
    const resultado = resultadoVacio();
    let cursor = 0;
    for (;;) {
        if (presupuesto.agotado()) return { ...resultado, incompleto: true };
        let lote: T[];
        try {
            lote = await buscarLote(cursor, tamanoLote);
        } catch (error) {
            console.error(`[tarea-diaria] ${trabajo}: no se pudo leer el siguiente lote`, error);
            return { ...resultado, incompleto: true, error: "No se pudo leer lo pendiente." };
        }
        for (const elemento of lote) {
            if (presupuesto.agotado()) return { ...resultado, incompleto: true };
            cursor = elemento.id;
            try {
                const estado = await procesar(elemento);
                if (estado === "pausado") return { ...resultado, incompleto: true };
                if (estado === "procesado") resultado.procesados++;
                else resultado.omitidos++;
            } catch (error) {
                resultado.fallidos++;
                registrarFalloElemento(trabajo, elemento.id, error);
            }
        }
        if (lote.length < tamanoLote) return resultado;
    }
}
