import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUser: vi.fn(), findToken: vi.fn(), upsertToken: vi.fn(), sendEmail: vi.fn(), after: vi.fn() }));
vi.mock("next/server", () => ({ after: mocks.after }));

vi.mock("@/lib/prisma", () => ({ prisma: {
    user: { findUnique: mocks.findUser },
    passwordResetToken: { findUnique: mocks.findToken, upsert: mocks.upsertToken },
} }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.sendEmail }));

import { programarEnlaceRecuperacion, solicitarEnlaceRecuperacion } from "./recuperacion";

const ANA = "ana@utchetumal.edu.mx";
const estudiante = { rol: "ESTUDIANTE", estudiante: { nombre: "Ana" }, empresa: null, admin: null };

describe("pedir el enlace de recuperación (RN-CTA-14, HZ-11)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.sendEmail.mockResolvedValue({ success: true });
    });

    it("HZ-11 el trabajo se deja para después de responder: la respuesta no espera la base ni el correo", async () => {
        mocks.findUser.mockResolvedValue(estudiante);
        mocks.findToken.mockResolvedValue(null);
        programarEnlaceRecuperacion(ANA, "https://joby.example");
        expect(mocks.after).toHaveBeenCalledOnce();
        expect(mocks.findUser).not.toHaveBeenCalled();
        await mocks.after.mock.calls[0][0]();
        expect(mocks.sendEmail).toHaveBeenCalledOnce();
    });

    it("HZ-11 si la base falla después de responder, el error solo queda en el registro del servidor", async () => {
        mocks.findUser.mockRejectedValue(new Error("base caída"));
        programarEnlaceRecuperacion(ANA, "https://joby.example");
        await expect(mocks.after.mock.calls[0][0]()).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalled();
    });

    it("RN-CTA-14 con un correo registrado guarda un enlace que vence a los 15 minutos y lo manda", async () => {
        mocks.findUser.mockResolvedValue(estudiante);
        mocks.findToken.mockResolvedValue(null);
        const antes = Date.now();
        await solicitarEnlaceRecuperacion(ANA, "https://joby.example");

        const { create } = mocks.upsertToken.mock.calls[0][0];
        expect(create.email).toBe(ANA);
        expect(create.expiresAt.getTime() - antes).toBeGreaterThanOrEqual(15 * 60 * 1000 - 50);
        expect(create.expiresAt.getTime() - antes).toBeLessThanOrEqual(15 * 60 * 1000 + 1000);
        const correo = mocks.sendEmail.mock.calls[0][0];
        expect(correo.to).toBe(ANA);
        expect(correo.buttonUrl).toMatch(/^https:\/\/joby\.example\/recuperar-contrasena\/confirmar\?token=.+/);
        expect(correo.message).toContain("válido por 15 minutos y solo puede ser usado una vez");
        // Solo se guarda el hash: el token del enlace no está en la base
        expect(correo.buttonUrl).not.toContain(create.tokenHash);
    });

    it("HZ-11 con un correo que no existe no guarda ni manda nada", async () => {
        mocks.findUser.mockResolvedValue(null);
        await expect(solicitarEnlaceRecuperacion("nadie@utchetumal.edu.mx", "https://joby.example")).resolves.toBeUndefined();
        expect(mocks.upsertToken).not.toHaveBeenCalled();
        expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it("HZ-11 si lo pidió hace menos de 2 minutos, no manda otro", async () => {
        mocks.findUser.mockResolvedValue(estudiante);
        mocks.findToken.mockResolvedValue({ createdAt: new Date(Date.now() - 60_000) });
        await solicitarEnlaceRecuperacion(ANA, "https://joby.example");
        expect(mocks.sendEmail).not.toHaveBeenCalled();
        expect(mocks.upsertToken).not.toHaveBeenCalled();
    });

    it("HZ-11 pasados los 2 minutos, manda uno nuevo", async () => {
        mocks.findUser.mockResolvedValue(estudiante);
        mocks.findToken.mockResolvedValue({ createdAt: new Date(Date.now() - 3 * 60_000) });
        await solicitarEnlaceRecuperacion(ANA, "https://joby.example");
        expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    });

    it("HZ-11 si el correo no sale, no lanza error: la falla solo queda en el registro del servidor", async () => {
        mocks.findUser.mockResolvedValue(estudiante);
        mocks.findToken.mockResolvedValue(null);
        mocks.sendEmail.mockResolvedValue({ success: false, error: "proveedor caído" });
        await expect(solicitarEnlaceRecuperacion(ANA, "https://joby.example")).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalled();
    });
});
