import { beforeEach, describe, expect, it, vi } from "vitest";
import { RolUsuario } from "@prisma/client";

const mocks = vi.hoisted(() => ({ usuario: vi.fn(), archivo: vi.fn() }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({ prisma: { archivoCV: { findUnique: mocks.archivo } } }));

import { GET } from "./route";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue({ id: 7, rol: RolUsuario.ESTUDIANTE, estudiante: { id: 3, usuarioId: 7, cvArchivoId: 55 } });
    mocks.archivo.mockResolvedValue({ contenido: new Uint8Array(Buffer.from("%PDF-1.4 perfil")) });
});

describe("GET /api/cv/perfil (RN-POS-05)", () => {
    it("RN-POS-05 el estudiante abre el CV de su perfil", async () => {
        const res = await GET();
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toBe("application/pdf");
        expect(mocks.archivo).toHaveBeenCalledWith({ where: { id: 55 }, select: { contenido: true } });
    });

    it.each([
        ["sin sesión", null],
        ["una empresa", { id: 7, rol: RolUsuario.EMPRESA, estudiante: null }],
        ["un estudiante sin CV", { id: 7, rol: RolUsuario.ESTUDIANTE, estudiante: { id: 3, usuarioId: 7, cvArchivoId: null } }],
    ])("RN-POS-05 responde «no encontrado» a %s", async (_caso, cuenta) => {
        mocks.usuario.mockResolvedValue(cuenta);
        expect((await GET()).status).toBe(404);
        expect(mocks.archivo).not.toHaveBeenCalled();
    });
});
