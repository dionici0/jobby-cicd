import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ procesar: vi.fn(), after: vi.fn() }));
vi.mock("@/lib/notificaciones/outboxProcessor", () => ({ procesarOutboxEventos: mocks.procesar }));
vi.mock("next/server", () => ({ after: mocks.after }));

import { enviarCorreosAlMomento, enviarCorreosAlTerminar, enviarCorreosEnCola, vaciarColaUnaVez } from "./envioAlMomento";

const lote = (procesados: number, omitidos = 0, errores = 0) => ({ procesados, omitidos, errores });

beforeEach(() => {
    mocks.procesar.mockReset();
    mocks.after.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe("enviarCorreosEnCola", () => {
    it("RN-NOT-01 pide lotes de correos nuevos hasta vaciar la cola: 30 correos salen en cuatro lotes", async () => {
        mocks.procesar.mockResolvedValueOnce(lote(10)).mockResolvedValueOnce(lote(10)).mockResolvedValueOnce(lote(9, 0, 1))
            .mockResolvedValueOnce(lote(0));
        expect(await enviarCorreosEnCola()).toEqual({ procesados: 29, omitidos: 0, errores: 1 });
        expect(mocks.procesar).toHaveBeenCalledTimes(4);
        // Solo los que nunca se intentaron: los reintentos son de la tarea diaria
        expect(mocks.procesar).toHaveBeenCalledWith(10, { soloNuevos: true });
    });

    it("con la cola vacía hace una sola consulta", async () => {
        mocks.procesar.mockResolvedValue(lote(0));
        await enviarCorreosEnCola();
        expect(mocks.procesar).toHaveBeenCalledOnce();
    });

    it("se detiene al agotar su tiempo; lo demás lo manda la tarea diaria", async () => {
        mocks.procesar.mockResolvedValue(lote(10));
        await enviarCorreosEnCola(0);
        expect(mocks.procesar).toHaveBeenCalledOnce();
    });
});

describe("vaciarColaUnaVez", () => {
    it("RN-NOT-01 una vuelta a la vez: quien llega mientras tanto pide otra vuelta y espera la misma", async () => {
        let terminar: (valor: ReturnType<typeof lote>) => void = () => {};
        mocks.procesar
            .mockImplementationOnce(() => new Promise((resolver) => { terminar = resolver; }))
            .mockResolvedValue(lote(0));

        const primera = vaciarColaUnaVez();
        const segunda = vaciarColaUnaVez();
        const tercera = vaciarColaUnaVez();
        expect(segunda).toBe(primera);
        expect(tercera).toBe(primera);
        expect(mocks.procesar).toHaveBeenCalledOnce();

        terminar(lote(1));
        await primera;
        // La vuelta extra recoge lo que encolaron las otras dos peticiones
        expect(mocks.procesar).toHaveBeenCalledTimes(2);
    });

    it("las vueltas extra tienen tope: una racha de peticiones no la mantiene viva sin fin", async () => {
        let llamadas = 0;
        mocks.procesar.mockImplementation(async () => {
            llamadas++;
            // Cada vuelta, otra petición llega y pide otra
            void vaciarColaUnaVez();
            return lote(0);
        });
        await vaciarColaUnaVez();
        expect(llamadas).toBe(4);
    });

    it("un error no la deja trabada", async () => {
        mocks.procesar.mockRejectedValueOnce(new Error("base caída")).mockResolvedValue(lote(0));
        await vaciarColaUnaVez();
        expect(console.error).toHaveBeenCalled();
        await vaciarColaUnaVez();
        expect(mocks.procesar).toHaveBeenCalledTimes(2);
    });
});

describe("enviarCorreosAlMomento", () => {
    it("RN-NOT-01 deja el envío para después de responder", async () => {
        mocks.procesar.mockResolvedValue(lote(0));
        enviarCorreosAlMomento();
        expect(mocks.after).toHaveBeenCalledOnce();
        expect(mocks.procesar).not.toHaveBeenCalled();
        await mocks.after.mock.calls[0][0]();
        expect(mocks.procesar).toHaveBeenCalledOnce();
    });

    it("RN-NOT-01 dentro de enviarCorreosAlTerminar no usa after(): manda una vez, cuando el trabajo terminó", async () => {
        mocks.procesar.mockResolvedValue(lote(0));
        let enviadosDuranteElTrabajo = -1;
        const resultado = await enviarCorreosAlTerminar(async () => {
            enviarCorreosAlMomento();
            await Promise.resolve();
            enviarCorreosAlMomento();
            enviadosDuranteElTrabajo = mocks.procesar.mock.calls.length;
            return "listo";
        });
        expect(resultado).toBe("listo");
        expect(mocks.after).not.toHaveBeenCalled();
        expect(enviadosDuranteElTrabajo).toBe(0);
        expect(mocks.procesar).toHaveBeenCalledOnce();
    });

    it("si el trabajo falla, igual manda lo que alcanzó a confirmar; sin correos, no consulta", async () => {
        mocks.procesar.mockResolvedValue(lote(0));
        await expect(enviarCorreosAlTerminar(async () => {
            enviarCorreosAlMomento();
            throw new Error("lote fallido");
        })).rejects.toThrow("lote fallido");
        expect(mocks.procesar).toHaveBeenCalledOnce();

        mocks.procesar.mockClear();
        await enviarCorreosAlTerminar(async () => "sin correos");
        expect(mocks.procesar).not.toHaveBeenCalled();
    });

    it("fuera de una petición no falla: los manda la tarea diaria", () => {
        mocks.after.mockImplementation(() => { throw new Error("`after` was called outside a request scope."); });
        expect(() => enviarCorreosAlMomento()).not.toThrow();
    });
});

function archivosTs(dir: string): string[] {
    return readdirSync(dir).flatMap((nombre) => {
        const ruta = path.join(dir, nombre);
        if (statSync(ruta).isDirectory()) return nombre === "generated" ? [] : archivosTs(ruta);
        return /\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) ? [ruta] : [];
    });
}

describe("RN-NOT-01 guardia: todo lo que encola correos los manda al momento", () => {
    it("cada archivo que crea correos en la cola llama a enviarCorreosAlMomento, salvo la tarea diaria", () => {
        const src = path.resolve(__dirname, "../..");
        const tareaDiaria = path.join(src, "lib", "tareaDiaria");
        const sinComentarios = (ruta: string) => readFileSync(ruta, "utf8").split("\n")
            .filter((linea) => !/^\s*(\/\/|\*|\/\*)/.test(linea)).join("\n");
        const ENCOLA = /outboxEvento\.(create|createMany|createManyAndReturn|upsert)\(|INSERT INTO\s+"OutboxEvento"/gi;
        const encolan = archivosTs(src).filter((ruta) => new RegExp(ENCOLA.source, "i").test(sinComentarios(ruta)));
        expect(encolan.length).toBeGreaterThan(10);

        const sinEnvio = encolan
            .filter((ruta) => !ruta.startsWith(tareaDiaria))
            .filter((ruta) => {
                const codigo = sinComentarios(ruta);
                const creaciones = codigo.match(ENCOLA)?.length ?? 0;
                const envios = codigo.match(/enviarCorreosAlMomento\(\)/g)?.length ?? 0;
                return envios < creaciones;
            })
            .map((ruta) => path.relative(src, ruta));
        expect(sinEnvio).toEqual([]);
    });
});
