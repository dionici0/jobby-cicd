import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sesion: vi.fn(), admin: vi.fn(), actualizar: vi.fn(), bitacora: vi.fn(), revalidar: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        admin: { findUnique: mocks.admin },
        $transaction: (operacion: (tx: unknown) => unknown) =>
            operacion({ admin: { update: mocks.actualizar }, bitacoraAdmin: { create: mocks.bitacora } }),
    },
}));

import { completarPerfilAdmin } from "./adminConfig";

function datos(nombre = "rosa", apellidoPaterno = "díaz") {
    const formulario = new FormData();
    formulario.set("nombre", nombre);
    formulario.set("apellidoPaterno", apellidoPaterno);
    return formulario;
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sesion.mockResolvedValue({ userId: 5 });
    mocks.actualizar.mockResolvedValue({});
});

describe("completarPerfilAdmin (RN-ADM-02, PM 2026-11-22)", () => {
    it("RN-ADM-02 el superadmin edita sus datos en «Personal y Config»", async () => {
        mocks.admin.mockResolvedValue({ id: 1, nombre: "Rosa", apellidoPaterno: "Díaz", esSuperAdmin: true });
        expect(await completarPerfilAdmin(datos())).toEqual({ success: true });
        expect(mocks.actualizar.mock.calls[0][0].data).toMatchObject({ nombre: "Rosa", apellidoPaterno: "Díaz" });
        // Sin cambio de nombre no hay nada que registrar
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("RN-ADM-07 si el superadmin cambia su nombre, queda en la bitácora con el nombre anterior (KAN-47)", async () => {
        mocks.admin.mockResolvedValue({ id: 1, nombre: "Laura", apellidoPaterno: "Díaz", esSuperAdmin: true });
        await completarPerfilAdmin(datos("rosa", "díaz"));
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "ADMIN", adminId: 1, actorNombre: "Laura Díaz", accion: "ADMIN_DATOS_CAMBIADOS", objetivoTipo: "ADMIN",
            objetivoId: 1, motivo: null, antes: { nombre: "Laura Díaz" }, despues: { nombre: "Rosa Díaz" },
        } });
    });

    it("RN-ADM-02 un admin normal completa su perfil la primera vez, sin registro", async () => {
        mocks.admin.mockResolvedValue({ id: 2, nombre: "", apellidoPaterno: "", esSuperAdmin: false });
        expect(await completarPerfilAdmin(datos())).toEqual({ success: true });
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });

    it("HZ-116 al guardar refresca el layout del panel, que deja de mostrar el formulario", async () => {
        mocks.admin.mockResolvedValue({ id: 2, nombre: "", apellidoPaterno: "", esSuperAdmin: false });
        await completarPerfilAdmin(datos());
        expect(mocks.revalidar).toHaveBeenCalledExactlyOnceWith("/admin", "layout");
    });

    it("HZ-116 si no guarda, no refresca nada", async () => {
        mocks.admin.mockResolvedValue({ id: 2, nombre: "Luis", apellidoPaterno: "Mora", esSuperAdmin: false });
        await completarPerfilAdmin(datos());
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 después, un admin normal ya no cambia sus datos desde su cuenta", async () => {
        mocks.admin.mockResolvedValue({ id: 2, nombre: "Luis", apellidoPaterno: "Mora", esSuperAdmin: false });
        expect(await completarPerfilAdmin(datos())).toEqual({ error: "Ya completaste tus datos; no se pueden cambiar desde tu cuenta." });
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });
});
