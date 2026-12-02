import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    findToken: vi.fn(), transaction: vi.fn(), quitarBloqueos: vi.fn(), updateUser: vi.fn(), deleteToken: vi.fn(), findUser: vi.fn(),
    programar: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {
    passwordResetToken: { findUnique: mocks.findToken, delete: mocks.deleteToken },
    user: { update: mocks.updateUser, findUnique: mocks.findUser },
    $transaction: mocks.transaction,
} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/auth/recuperacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/auth/recuperacion")>()),
    programarEnlaceRecuperacion: mocks.programar,
}));
vi.mock("bcryptjs", () => ({ default: { genSalt: vi.fn(async () => "sal"), hash: vi.fn(async () => "hash-nuevo") } }));
vi.mock("@/lib/auth/limiteIntentos", () => ({ quitarBloqueosLogin: mocks.quitarBloqueos }));
const OPERACION_QUITAR_BLOQUEOS = { operacion: "quitar bloqueos" };

import { requestPasswordResetAction, resetPasswordAction } from "./recovery";
import { RESPUESTA_RECUPERACION } from "@/lib/auth/recuperacion";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.transaction.mockResolvedValue([]);
    mocks.deleteToken.mockReturnValue({ catch: vi.fn() });
    mocks.findUser.mockResolvedValue({ rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", verifiedAt: new Date("2026-10-01") });
});

function conCorreo(correo: string) {
    const datos = new FormData();
    datos.set("email", correo);
    return datos;
}

describe("pedir el enlace de recuperación (HZ-11)", () => {
    it("HZ-11 responde enseguida lo mismo para cualquier correo y deja el envío para después, con el correo normalizado", async () => {
        expect(await requestPasswordResetAction(conCorreo("  Ana@UTChetumal.edu.mx "))).toEqual({ success: true, message: RESPUESTA_RECUPERACION });
        expect(await requestPasswordResetAction(conCorreo("nadie@utchetumal.edu.mx"))).toEqual({ success: true, message: RESPUESTA_RECUPERACION });
        expect(mocks.programar).toHaveBeenNthCalledWith(1, "ana@utchetumal.edu.mx", expect.any(String));
        expect(mocks.programar).toHaveBeenNthCalledWith(2, "nadie@utchetumal.edu.mx", expect.any(String));
    });

    it("sin correo pide escribir uno válido", async () => {
        expect(await requestPasswordResetAction(new FormData())).toEqual({ error: "Por favor introduce un correo válido." });
        expect(mocks.programar).not.toHaveBeenCalled();
    });
});

describe("restablecer la contraseña (RN-CTA-18)", () => {
    it("RN-CTA-18 restablecer la contraseña quita el bloqueo del login, así nadie deja fuera al dueño a propósito", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "ana@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        mocks.quitarBloqueos.mockReturnValue(OPERACION_QUITAR_BLOQUEOS);
        expect(await resetPasswordAction("token", "NuevaClave1")).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.quitarBloqueos).toHaveBeenCalledWith("ana@utchetumal.edu.mx");
        // Va en la misma transacción que el cambio de contraseña: o pasan las dos cosas o ninguna
        expect(mocks.transaction.mock.calls[0][0]).toContain(OPERACION_QUITAR_BLOQUEOS);
    });

    it("RN-CTA-14 RN-CTA-17 restablecer la contraseña cierra todas las sesiones abiertas y gasta el enlace", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "ana@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        await resetPasswordAction("token", "NuevaClave1");
        expect(mocks.updateUser).toHaveBeenCalledWith({
            where: { correo: "ana@utchetumal.edu.mx" },
            data: { password_hash: "hash-nuevo", sesionVersion: { increment: 1 } },
        });
    });

    it("con un enlace inválido no quita nada", async () => {
        mocks.findToken.mockResolvedValue(null);
        expect(await resetPasswordAction("token", "NuevaClave1")).toEqual({ error: "El enlace es inválido o ya ha sido utilizado." });
        expect(mocks.quitarBloqueos).not.toHaveBeenCalled();
    });

    it("RN-CTA-14 un enlace vencido no cambia la contraseña y se borra", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "ana@utchetumal.edu.mx", expiresAt: new Date(Date.now() - 1000) });
        expect(await resetPasswordAction("token", "NuevaClave1")).toEqual({ error: "El enlace ha expirado. Por favor, solicita uno nuevo." });
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.deleteToken).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it("RN-CTA-14 el enlace se borra en la misma transacción que el cambio: sirve una sola vez", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "ana@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        const BORRAR = { operacion: "borrar enlace" };
        mocks.deleteToken.mockReturnValue(BORRAR);
        await resetPasswordAction("token", "NuevaClave1");
        expect(mocks.transaction.mock.calls[0][0]).toContain(BORRAR);
        expect(mocks.deleteToken).toHaveBeenCalledWith({ where: { id: 1 } });
    });

    it("RN-ADM-02 un admin nuevo crea su contraseña con el enlace: su correo queda verificado y su cuenta, activa (DEC-048)", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "rosa@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        mocks.findUser.mockResolvedValue({ rol: "ADMIN", estadoCuenta: "PENDIENTE", verifiedAt: null });
        expect(await resetPasswordAction("token", "NuevaClave1")).toEqual({ success: true, rol: "ADMIN" });
        expect(mocks.updateUser).toHaveBeenCalledWith({
            where: { correo: "rosa@utchetumal.edu.mx" },
            data: {
                password_hash: "hash-nuevo", sesionVersion: { increment: 1 },
                estadoCuenta: "ACTIVA", estadoCuentaAt: expect.any(Date), verifiedAt: expect.any(Date),
            },
        });
    });

    it("RN-ADM-02 restablecer la contraseña de un admin desactivado no lo reactiva", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "rosa@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        mocks.findUser.mockResolvedValue({ rol: "ADMIN", estadoCuenta: "DESACTIVADA", verifiedAt: new Date("2026-10-01") });
        await resetPasswordAction("token", "NuevaClave1");
        expect(mocks.updateUser.mock.calls[0][0].data).toEqual({ password_hash: "hash-nuevo", sesionVersion: { increment: 1 } });
    });

    it("RN-ADM-02 un admin desactivado que nunca creó su contraseña queda verificado, pero sigue desactivado", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "rosa@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        mocks.findUser.mockResolvedValue({ rol: "ADMIN", estadoCuenta: "DESACTIVADA", verifiedAt: null });
        await resetPasswordAction("token", "NuevaClave1");
        expect(mocks.updateUser.mock.calls[0][0].data).toEqual({
            password_hash: "hash-nuevo", sesionVersion: { increment: 1 }, verifiedAt: expect.any(Date),
        });
    });

    it("RN-CTA-14 el enlace de un correo que ya no tiene cuenta no sirve", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: "nadie@utchetumal.edu.mx", expiresAt: new Date(Date.now() + 60_000) });
        mocks.findUser.mockResolvedValue(null);
        expect(await resetPasswordAction("token", "NuevaClave1")).toEqual({ error: "El enlace es inválido o ya ha sido utilizado." });
        expect(mocks.transaction).not.toHaveBeenCalled();
    });
});
