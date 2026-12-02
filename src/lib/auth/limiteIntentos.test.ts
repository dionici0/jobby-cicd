import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ queryRaw: vi.fn(), executeRaw: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {
    $queryRaw: mocks.queryRaw, $executeRaw: mocks.executeRaw,
    contadorIntentos: { findMany: mocks.findMany, deleteMany: mocks.deleteMany },
} }));

import {
    NIVEL_CONEXION, NIVEL_CUENTA, borrarContadoresVencidos, claveConexion, claveCuenta, consultarBloqueoLogin,
    devolverIntentoLogin, mensajeBloqueo, nivelExcedido, ponerBloqueo, quitarBloqueosLogin, registrarFalloLogin,
    reservarEnVentana, reservarIntento, reservarIntentoLogin,
} from "./limiteIntentos";

const ANA = "ana@utchetumal.edu.mx";
const IP = "203.0.113.7";
const ahora = new Date("2026-11-04T15:00:00Z");
const MIN = 60_000;

beforeEach(() => {
    vi.resetAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.deleteMany.mockResolvedValue({ count: 0 });
    mocks.executeRaw.mockResolvedValue(1);
});

describe("RN-CTA-18 reglas de los dos niveles (DEC-007)", () => {
    it("RN-CTA-18 nivel 1: 10 fallos en 15 minutos, 15 minutos de espera; nivel 2: 30 en 1 hora, 1 hora", () => {
        expect(NIVEL_CONEXION).toEqual({ intentos: 10, ventanaMs: 15 * MIN, bloqueoMs: 15 * MIN });
        expect(NIVEL_CUENTA).toEqual({ intentos: 30, ventanaMs: 60 * MIN, bloqueoMs: 60 * MIN });
    });

    it("RN-CTA-18 nunca se bloquea una conexión completa: la clave de conexión siempre lleva la cuenta", () => {
        expect(claveConexion(ANA, IP)).toMatch(/^login:conexion:ana@utchetumal\.edu\.mx:[0-9a-f]{64}$/);
        expect(claveConexion(ANA, IP)).not.toBe(claveConexion("otra@utchetumal.edu.mx", IP));
        expect(claveCuenta(ANA)).toBe("login:cuenta:ana@utchetumal.edu.mx");
    });

    it("la IP no se guarda en claro", () => {
        expect(claveConexion(ANA, IP)).not.toContain(IP);
        expect(claveConexion(ANA, IP)).not.toBe(claveConexion(ANA, "203.0.113.8"));
    });
});

describe("RN-CTA-18 consultar y registrar fallos", () => {
    it("RN-CTA-18 sin contadores vigentes no hay bloqueo", async () => {
        expect(await consultarBloqueoLogin(ANA, IP, ahora)).toBeNull();
        expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
            where: { clave: { in: [claveCuenta(ANA), claveConexion(ANA, IP)] }, bloqueadoHasta: { gt: ahora } },
        }));
    });

    it("RN-CTA-18 el bloqueo de la cuenta manda sobre el de la conexión", async () => {
        const hasta = new Date(ahora.getTime() + 40 * MIN);
        mocks.findMany.mockResolvedValue([
            { clave: claveConexion(ANA, IP), bloqueadoHasta: new Date(ahora.getTime() + 5 * MIN) },
            { clave: claveCuenta(ANA), bloqueadoHasta: hasta },
        ]);
        expect(await consultarBloqueoLogin(ANA, IP, ahora)).toEqual({ nivel: "cuenta", hasta });
    });

    it("RN-CTA-18 reservar un intento lo suma y devuelve cuántos lleva la ventana", async () => {
        mocks.queryRaw.mockResolvedValue([{ intentos: 4 }]);
        expect(await reservarIntento("clave", ANA, NIVEL_CONEXION, ahora)).toBe(4);
        expect(mocks.executeRaw).not.toHaveBeenCalled();
    });

    it("reservarEnVentana devuelve también el inicio de la ventana y usa el cliente que recibe (KAN-44)", async () => {
        const inicio = new Date("2026-11-04T14:50:00Z");
        const tx = { $queryRaw: vi.fn(async () => [{ intentos: 2, ventanaInicio: inicio }]) };
        expect(await reservarEnVentana(tx as never, "soporte:x", null, NIVEL_CONEXION, ahora)).toEqual({ intentos: 2, ventanaInicio: inicio });
        expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
        expect(mocks.queryRaw).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 el intento se reserva en los dos niveles antes de comparar", async () => {
        mocks.queryRaw.mockImplementation(async (_sql: TemplateStringsArray, clave: string) => [{ intentos: clave === claveCuenta(ANA) ? 12 : 3 }]);
        expect(await reservarIntentoLogin(ANA, IP, ahora)).toEqual({ conexion: 3, cuenta: 12 });
    });

    it.each([
        [{ conexion: 10, cuenta: 30 }, null],
        [{ conexion: 11, cuenta: 5 }, "conexion"],
        [{ conexion: 2, cuenta: 31 }, "cuenta"],
        [{ conexion: 11, cuenta: 31 }, "cuenta"],
    ])("RN-CTA-18 con %j el nivel rebasado es %s", (reserva, nivel) => {
        expect(nivelExcedido(reserva)).toBe(nivel);
    });

    it("RN-CTA-18 al décimo fallo pone el bloqueo de la conexión hasta dentro de 15 minutos", async () => {
        expect(await registrarFalloLogin(ANA, IP, { conexion: 10, cuenta: 10 }, ahora)).toEqual({ cuentaRecienBloqueada: false });
        expect(mocks.executeRaw).toHaveBeenCalledOnce();
        const valores = mocks.executeRaw.mock.calls[0].slice(1);
        expect(valores).toContain(new Date(ahora.getTime() + 15 * MIN).toISOString());
        expect(valores).toContain(claveConexion(ANA, IP));
    });

    it("RN-CTA-18 por debajo de los dos límites no bloquea nada", async () => {
        await registrarFalloLogin(ANA, IP, { conexion: 9, cuenta: 29 }, ahora);
        expect(mocks.executeRaw).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 al fallo 30 bloquea la cuenta y avisa", async () => {
        expect(await registrarFalloLogin(ANA, IP, { conexion: 1, cuenta: 30 }, ahora)).toEqual({ cuentaRecienBloqueada: true });
    });

    it("RN-CTA-18 si otra petición ya puso el bloqueo, esta no avisa otra vez", async () => {
        mocks.executeRaw.mockResolvedValue(0);
        expect(await ponerBloqueo("clave", NIVEL_CUENTA, ahora)).toBe(false);
        expect(await registrarFalloLogin(ANA, IP, { conexion: 1, cuenta: 31 }, ahora)).toEqual({ cuentaRecienBloqueada: false });
    });

    it("RN-CTA-18 un acierto borra el contador de su conexión y devuelve su intento a la cuenta", async () => {
        await devolverIntentoLogin(ANA, IP);
        expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { clave: claveConexion(ANA, IP) } });
        expect(mocks.executeRaw.mock.calls[0].slice(1)).toEqual([claveCuenta(ANA)]);
    });

    it("RN-CTA-18 restablecer la contraseña quita los bloqueos de los dos niveles", async () => {
        await quitarBloqueosLogin(ANA);
        expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { correo: ANA, clave: { startsWith: "login:" } } });
    });

    it("HZ-45 la tarea diaria borra solo los contadores vencidos", async () => {
        mocks.deleteMany.mockResolvedValue({ count: 7 });
        expect(await borrarContadoresVencidos(ahora)).toBe(7);
        expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { vence: { lt: ahora } } });
    });
});

describe("RN-CTA-18 mensajes de bloqueo", () => {
    it("RN-CTA-18 nivel 1 dice cuánto esperar", () => {
        expect(mensajeBloqueo({ nivel: "conexion", hasta: new Date(ahora.getTime() + 14.2 * MIN) }, ahora))
            .toBe("Demasiados intentos fallidos. Espera 15 minutos para volver a intentarlo.");
        expect(mensajeBloqueo({ nivel: "conexion", hasta: new Date(ahora.getTime() + 20_000) }, ahora))
            .toBe("Demasiados intentos fallidos. Espera 1 minuto para volver a intentarlo.");
    });

    it("RN-CTA-18 nivel 2 ofrece restablecer la contraseña", () => {
        expect(mensajeBloqueo({ nivel: "cuenta", hasta: new Date(ahora.getTime() + 60 * MIN) }, ahora))
            .toBe("Esta cuenta está bloqueada por demasiados intentos fallidos. Vuelve a intentarlo en 60 minutos o restablece tu contraseña para entrar.");
    });
});
