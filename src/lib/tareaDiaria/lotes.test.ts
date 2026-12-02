import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crearPresupuesto, recorrerPorLotes, type Presupuesto } from "./lotes";

const sinLimite: Presupuesto = { agotado: () => false };

function pendientes(cantidad: number) {
    return Array.from({ length: cantidad }, (_, i) => ({ id: i + 1 }));
}

/** Simula una consulta `id > cursor ORDER BY id LIMIT tamano`. */
function buscarEn(lista: { id: number }[]) {
    return vi.fn(async (despuesDeId: number, tamano: number) =>
        lista.filter((e) => e.id > despuesDeId).slice(0, tamano));
}

beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("RN-NOT-09 recorrerPorLotes", () => {
    it("procesa todo lo pendiente en lotes, sin el tope de 25", async () => {
        const buscarLote = buscarEn(pendientes(250));
        const procesar = vi.fn(async () => "procesado" as const);

        const resultado = await recorrerPorLotes({ trabajo: "prueba", presupuesto: sinLimite, buscarLote, procesar });

        expect(resultado).toEqual({ procesados: 250, fallidos: 0, omitidos: 0, incompleto: false });
        expect(buscarLote.mock.calls).toEqual([[0, 100], [100, 100], [200, 100]]);
    });

    it("un elemento que falla se anota y los demás se procesan igual", async () => {
        const procesar = vi.fn(async ({ id }: { id: number }) => {
            if (id === 2) throw new Error("falló la base");
            return id === 3 ? "omitido" as const : "procesado" as const;
        });

        const resultado = await recorrerPorLotes({
            trabajo: "prueba", presupuesto: sinLimite, buscarLote: buscarEn(pendientes(4)), procesar,
        });

        expect(resultado).toEqual({ procesados: 2, fallidos: 1, omitidos: 1, incompleto: false });
        expect(procesar).toHaveBeenCalledTimes(4);
        expect(console.error).toHaveBeenCalledWith("[tarea-diaria] prueba: falló el elemento 2", expect.any(Error));
    });

    it("no vuelve a tomar en la misma corrida un elemento que falló", async () => {
        // La consulta real lo seguiría devolviendo: el cursor evita repetirlo.
        const buscarLote = buscarEn(pendientes(100));
        const procesar = vi.fn(async () => { throw new Error("siempre falla"); });

        const resultado = await recorrerPorLotes({ trabajo: "prueba", presupuesto: sinLimite, buscarLote, procesar });

        expect(resultado).toMatchObject({ fallidos: 100, incompleto: false });
        expect(procesar).toHaveBeenCalledTimes(100);
        expect(buscarLote.mock.calls).toEqual([[0, 100], [100, 100]]);
    });

    it("se detiene al agotar el tiempo y avisa que quedó incompleto", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        const presupuesto = crearPresupuesto(1_000);
        const procesar = vi.fn(async () => {
            vi.advanceTimersByTime(400);
            return "procesado" as const;
        });

        const resultado = await recorrerPorLotes({
            trabajo: "prueba", presupuesto, buscarLote: buscarEn(pendientes(10)), procesar,
        });

        expect(resultado).toEqual({ procesados: 3, fallidos: 0, omitidos: 0, incompleto: true });
    });

    it("un elemento pausado por tiempo deja el trabajo incompleto para la siguiente corrida", async () => {
        const procesar = vi.fn(async ({ id }: { id: number }) => id === 2 ? "pausado" as const : "procesado" as const);

        const resultado = await recorrerPorLotes({
            trabajo: "prueba", presupuesto: sinLimite, buscarLote: buscarEn(pendientes(5)), procesar,
        });

        expect(resultado).toEqual({ procesados: 1, fallidos: 0, omitidos: 0, incompleto: true });
        expect(procesar).toHaveBeenCalledTimes(2);
    });

    it("si falla la consulta conserva lo ya procesado y lo informa sin detalles internos", async () => {
        const buscarLote = vi.fn()
            .mockResolvedValueOnce(pendientes(100))
            .mockRejectedValueOnce(new Error("Prisma: connection reset"));

        const resultado = await recorrerPorLotes({
            trabajo: "prueba", presupuesto: sinLimite, buscarLote, procesar: async () => "procesado" as const,
        });

        expect(resultado).toEqual({
            procesados: 100, fallidos: 0, omitidos: 0, incompleto: true, error: "No se pudo leer lo pendiente.",
        });
    });
});
