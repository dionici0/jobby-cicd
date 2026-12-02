import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), findUser: vi.fn(), redirect: vi.fn((ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));

import { exigirPermisoAdmin } from "./exigirPermisoAdmin";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.redirect.mockImplementation((ruta: string): never => { throw new Error(`REDIRECT:${ruta}`); });
    mocks.session.mockResolvedValue({ userId: 1 });
    mocks.findUser.mockResolvedValue({ id: 1, rol: "ADMIN", admin: { esSuperAdmin: false } });
});

describe("las páginas del panel revisan su propio permiso (RN-ADM-09)", () => {
    it("RN-ADM-09 un admin puede ver la sección Estudiantes", async () => {
        await expect(exigirPermisoAdmin("admin.estudiantes.ver")).resolves.toBe(1);
    });

    it.each([
        ["sin sesión", () => mocks.session.mockResolvedValue(null)],
        ["un estudiante", () => mocks.findUser.mockResolvedValue({ id: 1, rol: "ESTUDIANTE", admin: null })],
        ["una empresa", () => mocks.findUser.mockResolvedValue({ id: 1, rol: "EMPRESA", admin: null })],
    ])("RN-ADM-09 %s no ve la sección Estudiantes: va al acceso de administradores", async (_caso, preparar) => {
        preparar();
        await expect(exigirPermisoAdmin("admin.estudiantes.ver")).rejects.toThrow(/^REDIRECT:\/admin\/login$/);
    });

    it("RN-ADM-02 una acción reservada al superadmin no la ve un admin normal: vuelve al Dashboard", async () => {
        await expect(exigirPermisoAdmin("admin.configuracion.editar")).rejects.toThrow(/^REDIRECT:\/admin$/);
    });

    it("KAN-47 sin sesión, el Dashboard no se redirige a sí mismo", async () => {
        mocks.session.mockResolvedValue(null);
        await expect(exigirPermisoAdmin("admin.dashboard")).rejects.toThrow(/^REDIRECT:\/admin\/login$/);
    });
});
