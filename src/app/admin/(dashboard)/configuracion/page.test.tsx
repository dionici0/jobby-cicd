import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sesion: vi.fn(), usuario: vi.fn(), admin: vi.fn(), admins: vi.fn(), lista: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: { user: { findUnique: mocks.usuario }, admin: { findUnique: mocks.admin, findMany: mocks.admins } },
}));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));
vi.mock("./FormEditarPerfil", () => ({ default: () => null }));
vi.mock("@/components/admin/AdminsConfiguracion", () => ({ default: mocks.lista }));

import AdminConfiguracionPage from "./page";

const admin = (id: number, esSuperAdmin: boolean) => ({
    id, nombre: "Ana", apellidoPaterno: "Paz", esSuperAdmin, usuarioId: id,
    usuario: { correo: `ana${id}@utchetumal.edu.mx`, estadoCuenta: "ACTIVA", verifiedAt: new Date(), estadoCuentaAt: new Date(), estadoCuentaMotivo: null },
});

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sesion.mockResolvedValue({ userId: 1 });
    mocks.admin.mockResolvedValue({ id: 1, nombre: "Ana" });
    mocks.admins.mockResolvedValue([admin(1, true), admin(2, false)]);
    mocks.lista.mockReturnValue(null);
});

describe("«Personal y Config» (RN-ADM-02, DEC-048)", () => {
    it("RN-ADM-02 un admin normal no entra, aunque escriba la dirección, y no se leen los admins", async () => {
        mocks.usuario.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { esSuperAdmin: false } });
        await expect(AdminConfiguracionPage()).rejects.toThrow(/^REDIRECT:\/admin$/);
        expect(mocks.admins).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 el superadmin ve a los admins con su estado, sin sus teléfonos", async () => {
        mocks.usuario.mockResolvedValue({ id: 1, rol: "ADMIN", admin: { esSuperAdmin: true } });
        const html = renderToStaticMarkup(await AdminConfiguracionPage());
        expect(html).toContain("Mis Datos de Administrador");
        expect(html).not.toContain("Modo Visualización");
        const { admins } = mocks.lista.mock.calls[0][0];
        expect(admins.map((a: { correo: string; esUnoMismo: boolean }) => [a.correo, a.esUnoMismo])).toEqual([
            ["ana1@utchetumal.edu.mx", true], ["ana2@utchetumal.edu.mx", false],
        ]);
        expect(JSON.stringify(admins)).not.toContain("telefono");
    });
});
