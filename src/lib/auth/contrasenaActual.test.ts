import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    contador: vi.fn(), borrar: vi.fn(), reservar: vi.fn(), bloquear: vi.fn(), comparar: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { contadorIntentos: { findUnique: mocks.contador, deleteMany: mocks.borrar } } }));
vi.mock("@/lib/auth/limiteIntentos", async (original) => ({
    ...(await original<typeof import("@/lib/auth/limiteIntentos")>()),
    reservarIntento: mocks.reservar,
    ponerBloqueo: mocks.bloquear,
}));
vi.mock("bcryptjs", () => ({ default: { compare: mocks.comparar } }));

import { claveContrasenaActual, revisarContrasenaConLimite } from "./contrasenaActual";

const AHORA = new Date("2026-11-30T18:00:00Z");
const AVISO = "La contraseña actual es incorrecta";
const revisar = () => revisarContrasenaConLimite("contrasena-actual:40", "hash", "intento", AVISO, AHORA);

beforeEach(() => {
    vi.resetAllMocks();
    mocks.contador.mockResolvedValue(null);
    mocks.reservar.mockResolvedValue(1);
    mocks.comparar.mockResolvedValue(false);
});

describe("contraseña actual con límite de intentos (RN-CTA-18, HZ-98)", () => {
    it("HZ-98 el contador es por cuenta", () => {
        expect(claveContrasenaActual(40)).toBe("contrasena-actual:40");
    });

    it("HZ-98 con un bloqueo vigente dice cuánto esperar y no compara la contraseña", async () => {
        mocks.contador.mockResolvedValue({ bloqueadoHasta: new Date(AHORA.getTime() + 5 * 60_000) });

        expect(await revisar()).toBe("Demasiados intentos con la contraseña. Intenta de nuevo en 5 minutos.");
        expect(mocks.reservar).not.toHaveBeenCalled();
        expect(mocks.comparar).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 cuenta el intento antes de comparar; el correcto borra el contador", async () => {
        mocks.comparar.mockResolvedValue(true);

        expect(await revisar()).toBeNull();
        expect(mocks.reservar).toHaveBeenCalledWith("contrasena-actual:40", null, expect.objectContaining({ intentos: 10 }), AHORA);
        expect(mocks.borrar).toHaveBeenCalledWith({ where: { clave: "contrasena-actual:40" } });
    });

    it("RN-CTA-18 el décimo fallo pone 15 minutos de espera; antes, solo dice que es incorrecta", async () => {
        mocks.reservar.mockResolvedValue(9);
        expect(await revisar()).toBe(AVISO);
        expect(mocks.bloquear).not.toHaveBeenCalled();

        mocks.reservar.mockResolvedValue(10);
        expect(await revisar()).toBe(AVISO);
        expect(mocks.bloquear).toHaveBeenCalledWith("contrasena-actual:40", expect.objectContaining({ bloqueoMs: 15 * 60_000 }), AHORA);
    });

    it("RN-CTA-18 pasado el límite responde con la espera sin comparar", async () => {
        mocks.reservar.mockResolvedValue(11);

        expect(await revisar()).toBe("Demasiados intentos con la contraseña. Intenta de nuevo en 15 minutos.");
        expect(mocks.comparar).not.toHaveBeenCalled();
    });
});
