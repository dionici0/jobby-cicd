// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ getSession: vi.fn(), findUnique: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: m.getSession }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: m.findUnique } } }));

import { SOLO_ESTUDIANTES_IA, estudianteParaIa } from "./estudianteIa";

describe("estudianteParaIa (HZ-77)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        m.getSession.mockResolvedValue({ userId: 7 });
    });

    it("sin sesión responde 401 sin consultar la base", async () => {
        m.getSession.mockResolvedValue(null);
        const resultado = await estudianteParaIa();
        expect("respuesta" in resultado && resultado.respuesta.status).toBe(401);
        expect(m.findUnique).not.toHaveBeenCalled();
    });

    it("un estudiante con su cuenta activa pasa con sus ids", async () => {
        m.findUnique.mockResolvedValue({ rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", estudiante: { id: 70 } });
        expect(await estudianteParaIa()).toEqual({ usuarioId: 7, estudianteId: 70 });
    });

    it.each([
        ["una empresa", { rol: "EMPRESA", estadoCuenta: "ACTIVA", estudiante: null }],
        ["un admin", { rol: "ADMIN", estadoCuenta: "ACTIVA", estudiante: null }],
        ["un estudiante con la cuenta desactivada", { rol: "ESTUDIANTE", estadoCuenta: "DESACTIVADA", estudiante: { id: 70 } }],
        ["un usuario que ya no existe", null],
    ])("%s recibe 403", async (_caso, usuario) => {
        m.findUnique.mockResolvedValue(usuario);
        const resultado = await estudianteParaIa();
        if (!("respuesta" in resultado)) throw new Error("debía rechazarse");
        expect(resultado.respuesta.status).toBe(403);
        expect(await resultado.respuesta.json()).toEqual({ error: "SOLO_ESTUDIANTES", message: SOLO_ESTUDIANTES_IA });
    });
});
