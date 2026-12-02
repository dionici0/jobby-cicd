import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    findToken: vi.fn(), deleteToken: vi.fn(), updateUser: vi.fn(), transaction: vi.fn(), quitarBloqueos: vi.fn(), findUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {
    passwordResetToken: { findUnique: mocks.findToken, delete: mocks.deleteToken },
    user: { update: mocks.updateUser, findUnique: mocks.findUser },
    $transaction: mocks.transaction,
} }));
vi.mock("bcryptjs", () => ({ default: { genSalt: vi.fn(async () => "sal"), hash: vi.fn(async () => "hash-nuevo") } }));
vi.mock("@/lib/auth/limiteIntentos", () => ({ quitarBloqueosLogin: mocks.quitarBloqueos }));

import { POST } from "./route";

const ANA = "ana@utchetumal.edu.mx";

function peticion(cuerpo: unknown) {
    return new Request("http://localhost/api/v1/auth/reset-password", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo),
    });
}

describe("POST /api/v1/auth/reset-password (RN-CTA-14)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.transaction.mockResolvedValue([]);
        mocks.deleteToken.mockReturnValue({ catch: vi.fn() });
        mocks.findUser.mockResolvedValue({ rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", verifiedAt: new Date("2026-10-01") });
    });

    it("RN-CTA-14 desde la app, restablecer cierra todas las sesiones y gasta el enlace", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: ANA, expiresAt: new Date(Date.now() + 60_000) });
        const BORRAR = { operacion: "borrar enlace" };
        mocks.deleteToken.mockReturnValue(BORRAR);
        const respuesta = await POST(peticion({ token: "token", passwordNueva: "NuevaClave1" }));
        expect(await respuesta.json()).toEqual({ success: true });
        expect(mocks.updateUser).toHaveBeenCalledWith({
            where: { correo: ANA },
            data: { password_hash: "hash-nuevo", sesionVersion: { increment: 1 } },
        });
        expect(mocks.transaction.mock.calls[0][0]).toContain(BORRAR);
    });

    it("RN-CTA-14 un enlace vencido no cambia la contraseña", async () => {
        mocks.findToken.mockResolvedValue({ id: 1, email: ANA, expiresAt: new Date(Date.now() - 1000) });
        const respuesta = await POST(peticion({ token: "token", passwordNueva: "NuevaClave1" }));
        expect(respuesta.status).toBe(400);
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("RN-CTA-14 un enlace ya usado no sirve", async () => {
        mocks.findToken.mockResolvedValue(null);
        const respuesta = await POST(peticion({ token: "token", passwordNueva: "NuevaClave1" }));
        expect(await respuesta.json()).toEqual({ error: "El enlace es inválido o ya ha sido utilizado." });
    });
});
