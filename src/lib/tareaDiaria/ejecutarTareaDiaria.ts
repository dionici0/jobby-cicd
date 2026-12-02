import { hoyEnChetumal, type FechaCalendario } from "@/lib/fechasChetumal";
import { cerrarPostulacionesSinRespuesta, enviarRecordatoriosSinRespuesta } from "./candidatosSinRespuesta";
import { procesarCierresPorLotes, reintentarCorreos } from "./colas";
import { borrarContadoresDeIntentosVencidos } from "./contadoresVencidos";
import { borrarCuentasProgramadas } from "./cuentasProgramadas";
import { borrarCambiosCorreoVencidos } from "./cambiosCorreoVencidos";
import { borrarConstanciasSinEnviar } from "./constanciasSinEnviar";
import { crearPresupuesto, resultadoVacio, type ContextoTrabajo, type ResultadoTrabajo } from "./lotes";
import { purgarRegistrosSinVerificar } from "./registrosSinVerificar";
import { vencerVacantes } from "./vacantesVencidas";
import { cerrarVacantesDeSuspendidas } from "./suspensionesVencidas";
import { enviarResumenesDePostulaciones } from "./resumenPostulaciones";

/** Tiempo total de la corrida, por debajo del límite de una función de Vercel. */
export const TIEMPO_MAXIMO_MS = 50_000;
/** Tiempo que se guarda al final para enviar los correos que encolaron los demás trabajos. */
export const RESERVA_CORREOS_MS = 10_000;

type Trabajo = (contexto: ContextoTrabajo) => Promise<ResultadoTrabajo>;

/**
 * RN-NOT-09. El orden importa: primero se borra lo que ya no debe recibir avisos, luego se vence y se
 * cierra, y al final (`correos`) sale lo que encolaron los trabajos anteriores. KAN-38, KAN-37 y KAN-43 ya agregaron
 * los suyos. KAN-41 quitó `reservasVencidas`: ya no hay reservas de plaza (DEC-024).
 */
const TRABAJOS: ReadonlyArray<readonly [string, Trabajo]> = [
    ["contadoresVencidos", borrarContadoresDeIntentosVencidos],
    ["registrosSinVerificar", purgarRegistrosSinVerificar],
    ["cuentasProgramadas", borrarCuentasProgramadas],
    // KAN-38: la CSF que nunca se envió a revisión (RN-EMP-12) y los cambios de correo sin confirmar (RN-EMP-16)
    ["constanciasSinEnviar", borrarConstanciasSinEnviar],
    ["cambiosCorreoVencidos", (contexto) => borrarCambiosCorreoVencidos(contexto)],
    ["vacantesVencidas", vencerVacantes],
    ["cierresPorLotes", procesarCierresPorLotes],
    // KAN-37: las vacantes y postulaciones de una empresa que lleva 30 días suspendida (RN-EMP-09)
    ["suspensionesVencidas", cerrarVacantesDeSuspendidas],
    ["recordatoriosSinRespuesta", enviarRecordatoriosSinRespuesta],
    ["cierresSinRespuesta", cerrarPostulacionesSinRespuesta],
    // KAN-43 (DEC-053): el resumen de postulaciones nuevas, después de los cierres para no contar las que ya tienen respuesta
    ["resumenPostulaciones", (contexto) => enviarResumenesDePostulaciones(contexto)],
];

export type ResumenTareaDiaria = {
    /** Ningún elemento ni trabajo falló. */
    ok: boolean;
    /** Todos los trabajos terminaron lo pendiente; si no, la siguiente corrida continúa. */
    completa: boolean;
    fecha: FechaCalendario;
    inicio: string;
    duracionMs: number;
    trabajos: Record<string, ResultadoTrabajo>;
};

async function ejecutarAislado(nombre: string, trabajo: () => Promise<ResultadoTrabajo>): Promise<ResultadoTrabajo> {
    try {
        return await trabajo();
    } catch (error) {
        console.error(`[tarea-diaria] ${nombre}: el trabajo falló`, error);
        return { ...resultadoVacio(), incompleto: true, error: "No se pudo completar el trabajo." };
    }
}

function registrarResumen(resumen: ResumenTareaDiaria) {
    console.info(`[tarea-diaria] ${resumen.fecha} terminó en ${resumen.duracionMs} ms`, JSON.stringify(resumen.trabajos));
    if (!resumen.completa) {
        const pendientes = Object.entries(resumen.trabajos).filter(([, r]) => r.incompleto).map(([nombre]) => nombre);
        console.warn(`[tarea-diaria] No terminó: ${pendientes.join(", ")}. La siguiente corrida sigue con lo pendiente.`);
    }
}

export async function ejecutarTareaDiaria(ahora: Date = new Date()): Promise<ResumenTareaDiaria> {
    const inicio = Date.now();
    const hoy = hoyEnChetumal(ahora);
    const presupuestoTrabajos = crearPresupuesto(inicio + TIEMPO_MAXIMO_MS - RESERVA_CORREOS_MS);
    const presupuestoCorreos = crearPresupuesto(inicio + TIEMPO_MAXIMO_MS);

    const trabajos: Record<string, ResultadoTrabajo> = {};
    for (const [nombre, trabajo] of TRABAJOS) {
        trabajos[nombre] = await ejecutarAislado(nombre, () => trabajo({ hoy, presupuesto: presupuestoTrabajos }));
    }
    trabajos.correos = await ejecutarAislado("correos", () => reintentarCorreos({ hoy, presupuesto: presupuestoCorreos }));

    const resultados = Object.values(trabajos);
    const resumen: ResumenTareaDiaria = {
        ok: resultados.every((r) => r.fallidos === 0 && !r.error),
        completa: resultados.every((r) => !r.incompleto),
        fecha: hoy,
        inicio: ahora.toISOString(),
        duracionMs: Date.now() - inicio,
        trabajos,
    };
    registrarResumen(resumen);
    return resumen;
}
