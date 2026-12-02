import { AsyncLocalStorage } from "node:async_hooks";
import { after } from "next/server";
import { procesarOutboxEventos } from "@/lib/notificaciones/outboxProcessor";

// RN-NOT-01 (DEC-052, KAN-29): un correo que una acción guarda en la cola sale justo después de responderle al usuario,
// sin hacerlo esperar. Cada correo se intenta una vez al momento; si falla, queda en la cola con su error y la tarea
// diaria lo reintenta.

const LOTE = 10;
const PRESUPUESTO_MS = 20_000;
/** Vueltas extra que pide quien llega mientras otra está en curso; lo que no alcance lo toma la siguiente acción o la tarea diaria. */
const VUELTAS_MAXIMAS = 3;

/**
 * Manda, por lotes, los correos de la cola que nunca se intentaron, hasta vaciarla o agotar el tiempo. El tiempo se
 * revisa entre lotes: un lote de 10 con ZeptoMail colgado tarda a lo mucho 10 × 10 segundos.
 */
export async function enviarCorreosEnCola(presupuestoMs = PRESUPUESTO_MS) {
    const fin = Date.now() + presupuestoMs;
    const total = { procesados: 0, omitidos: 0, errores: 0 };
    do {
        const lote = await procesarOutboxEventos(LOTE, { soloNuevos: true });
        total.procesados += lote.procesados;
        total.omitidos += lote.omitidos;
        total.errores += lote.errores;
        if (lote.procesados + lote.omitidos + lote.errores < LOTE) break;
    } while (Date.now() < fin);
    return total;
}

let enCurso: Promise<void> | null = null;
let otraVuelta = false;

/**
 * Una sola vuelta a la vez por instancia del servidor: un ciclo que encola 30 correos, o dos peticiones al mismo tiempo,
 * no abren 30 vueltas con sus conexiones a la base. Quien llega mientras hay una en curso pide otra al terminar (así
 * salen también sus correos) y espera a que acabe, para que la función siga viva hasta entonces. Las vueltas extra tienen
 * tope, para que una racha de peticiones no la mantenga viva sin fin.
 */
export function vaciarColaUnaVez(): Promise<void> {
    if (enCurso) {
        otraVuelta = true;
        return enCurso;
    }
    // La promesa existe antes de empezar: quien llegue mientras corre la primera parte de la vuelta ya la ve en curso
    let terminar: () => void = () => {};
    const vuelta = new Promise<void>((resolver) => { terminar = resolver; });
    enCurso = vuelta;
    void (async () => {
        try {
            let vueltas = 0;
            do {
                otraVuelta = false;
                await enviarCorreosEnCola();
                vueltas++;
            } while (otraVuelta && vueltas <= VUELTAS_MAXIMAS);
        } catch (error) {
            console.error("[correo] No se pudo enviar la cola al momento; la tarea diaria lo reintenta.", error);
        } finally {
            enCurso = null;
            terminar();
        }
    })();
    return vuelta;
}

const diferidos = new AsyncLocalStorage<{ pendiente: boolean }>();

/**
 * Se llama junto a cada `outboxEvento.create`/`createMany`, también dentro de la transacción: `after()` corre cuando ya
 * se respondió, y para entonces la transacción de la acción terminó (si se deshizo, no hay nada nuevo que mandar).
 *
 * Dentro de un trabajo que ya corre en `after()`, Next arranca un `after()` nuevo de inmediato, antes del commit de la
 * transacción que lo pidió (revisión de KAN-29). Por eso ese trabajo va envuelto en `enviarCorreosAlTerminar`, y aquí
 * solo se anota que hay correos.
 */
export function enviarCorreosAlMomento(): void {
    const diferido = diferidos.getStore();
    if (diferido) {
        diferido.pendiente = true;
        return;
    }
    try {
        after(vaciarColaUnaVez);
    } catch {
        // Fuera de una petición (scripts, pruebas) `after()` no existe: estos correos los manda la tarea diaria
    }
}

/**
 * Para un trabajo que encola correos y ya corre después de responder (dentro de `after()`): los manda cuando el trabajo
 * terminó, con sus transacciones ya confirmadas. Si el trabajo falla, se manda lo que alcanzó a confirmar.
 */
export async function enviarCorreosAlTerminar<T>(trabajo: () => Promise<T>): Promise<T> {
    const marca = { pendiente: false };
    try {
        return await diferidos.run(marca, trabajo);
    } finally {
        if (marca.pendiente) await vaciarColaUnaVez();
    }
}
