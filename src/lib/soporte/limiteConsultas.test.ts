import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn() }));
/** El cliente de la transacción que guarda la consulta. */
const tx = { $queryRaw: mocks.queryRaw } as never;

import {
    CORREOS_DE_CONSULTAS_AL_DIA, LIMITE_POR_CONEXION, LIMITE_POR_CORREO, claveConexionConsulta, claveCorreoConsulta,
    claveCorreosDelDia, mensajeLimiteConsulta, reservarConsulta, reservarCorreoDelDia, textoEspera,
} from "./limiteConsultas";

const MIN = 60_000;
const HORA = 60 * MIN;
const ahora = new Date("2026-11-23T18:00:00Z");
const CORREO = "Ana.Lopez@Gmail.com";
const IP = "203.0.113.7";

/** Simula el contador: cuántos lleva cada clave y desde cuándo. */
function contadores(porClave: Record<string, { intentos: number; desdeMs?: number }>) {
    mocks.queryRaw.mockImplementation(async (_sql: TemplateStringsArray, clave: string) => {
        const fila = porClave[clave] ?? { intentos: 1 };
        return [{ intentos: fila.intentos, ventanaInicio: new Date(ahora.getTime() - (fila.desdeMs ?? 0)) }];
    });
}

beforeEach(() => vi.resetAllMocks());

describe("DEC-066 límites del Centro de ayuda (PM, 2026-11-23)", () => {
    it("DEC-066 3 consultas por correo en 24 horas, 10 por conexión por hora y 20 correos al día", () => {
        expect(LIMITE_POR_CORREO).toEqual({ intentos: 3, ventanaMs: 24 * HORA, bloqueoMs: 0 });
        expect(LIMITE_POR_CONEXION).toEqual({ intentos: 10, ventanaMs: HORA, bloqueoMs: 0 });
        expect(CORREOS_DE_CONSULTAS_AL_DIA).toBe(20);
    });

    it("DEC-066 las claves no llevan el correo ni la IP en claro; el correo cuenta igual con mayúsculas o espacios", () => {
        const clave = claveCorreoConsulta(CORREO);
        expect(clave).toMatch(/^soporte:correo:[0-9a-f]{64}$/);
        expect(clave.toLowerCase()).not.toContain("ana");
        expect(claveCorreoConsulta("  ana.lopez@gmail.com ")).toBe(clave);
        expect(claveConexionConsulta(IP)).toMatch(/^soporte:conexion:[0-9a-f]{64}$/);
        expect(claveConexionConsulta(IP)).not.toContain(IP);
        // El correo y la conexión no comparten contador aunque el texto coincida
        expect(claveConexionConsulta("x")).not.toBe(claveCorreoConsulta("x").replace("correo", "conexion"));
        expect(claveCorreosDelDia("2026-11-23")).toBe("soporte:correos-del-dia:2026-11-23");
    });

    it("DEC-066 dentro de los dos límites deja pasar; cuenta en los dos contadores, siempre correo y luego conexión", async () => {
        contadores({ [claveCorreoConsulta(CORREO)]: { intentos: 3 }, [claveConexionConsulta(IP)]: { intentos: 10 } });
        expect(await reservarConsulta(tx, CORREO, IP, ahora)).toBeNull();
        expect(mocks.queryRaw).toHaveBeenCalledTimes(2);
        // El mismo orden en todas las transacciones: dos envíos a la vez no se esperan uno al otro
        expect(mocks.queryRaw.mock.calls.map((llamada) => llamada[1])).toEqual([claveCorreoConsulta(CORREO), claveConexionConsulta(IP)]);
        // La columna `correo` del contador queda vacía: solo la usa el login
        for (const llamada of mocks.queryRaw.mock.calls) expect(llamada[2]).toBeNull();
    });

    it("DEC-066 la cuarta del mismo correo se rechaza con lo que falta para que termine su ventana", async () => {
        contadores({ [claveCorreoConsulta(CORREO)]: { intentos: 4, desdeMs: 20 * HORA } });
        expect(await reservarConsulta(tx, CORREO, IP, ahora)).toEqual({ limite: "correo", esperaMs: 4 * HORA });
    });

    it("DEC-066 la consulta 11 de la misma conexión en una hora se rechaza", async () => {
        contadores({ [claveConexionConsulta(IP)]: { intentos: 11, desdeMs: 45 * MIN } });
        expect(await reservarConsulta(tx, CORREO, IP, ahora)).toEqual({ limite: "conexion", esperaMs: 15 * MIN });
    });

    it("DEC-066 si pasa los dos límites, manda el que obliga a esperar más", async () => {
        contadores({
            [claveCorreoConsulta(CORREO)]: { intentos: 5, desdeMs: 23 * HORA + 30 * MIN },
            [claveConexionConsulta(IP)]: { intentos: 12, desdeMs: 10 * MIN },
        });
        // Al correo le faltan 30 minutos y a la conexión 50
        expect(await reservarConsulta(tx, CORREO, IP, ahora)).toEqual({ limite: "conexion", esperaMs: 50 * MIN });
        contadores({
            [claveCorreoConsulta(CORREO)]: { intentos: 5, desdeMs: 2 * HORA },
            [claveConexionConsulta(IP)]: { intentos: 12, desdeMs: 10 * MIN },
        });
        expect(await reservarConsulta(tx, CORREO, IP, ahora)).toEqual({ limite: "correo", esperaMs: 22 * HORA });
    });

    it("DEC-066 el tope diario cuenta por día de Chetumal: la consulta 20 todavía manda correo, la 21 no", async () => {
        mocks.queryRaw.mockResolvedValue([{ intentos: 20, ventanaInicio: ahora }]);
        expect(await reservarCorreoDelDia(tx, ahora)).toBe(true);
        // 18:00 UTC del 23 es el 23 en Chetumal; a las 04:00 UTC del 24 todavía es el 23
        expect(mocks.queryRaw.mock.calls[0][1]).toBe("soporte:correos-del-dia:2026-11-23");
        mocks.queryRaw.mockResolvedValue([{ intentos: 21, ventanaInicio: ahora }]);
        expect(await reservarCorreoDelDia(tx, new Date("2026-11-24T04:00:00Z"))).toBe(false);
        expect(mocks.queryRaw.mock.calls[1][1]).toBe("soporte:correos-del-dia:2026-11-23");
    });

    it("textoEspera redondea hacia arriba, en minutos o en horas", () => {
        expect(textoEspera(0)).toBe("1 minuto");
        expect(textoEspera(61_000)).toBe("2 minutos");
        expect(textoEspera(59 * MIN)).toBe("59 minutos");
        expect(textoEspera(60 * MIN)).toBe("1 hora");
        expect(textoEspera(61 * MIN)).toBe("2 horas");
        expect(textoEspera(4 * HORA)).toBe("4 horas");
    });

    it("mensajeLimiteConsulta dice cuál límite y cuánto falta (textos provisionales)", () => {
        expect(mensajeLimiteConsulta({ limite: "correo", esperaMs: 4 * HORA }))
            .toBe("Ya recibimos 3 consultas de este correo. Podrás enviar otra en 4 horas.");
        expect(mensajeLimiteConsulta({ limite: "conexion", esperaMs: 15 * MIN }))
            .toBe("Se enviaron muchas consultas desde esta conexión. Podrás enviar otra en 15 minutos.");
    });
});
