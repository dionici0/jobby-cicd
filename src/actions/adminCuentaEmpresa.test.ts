import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";

const mocks = vi.hoisted(() => ({ sesion: vi.fn(), revalidar: vi.fn(), error: vi.fn(), correo: vi.fn(), nombre: vi.fn() }));

vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/logger", () => ({ logger: { error: mocks.error } }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/empresas/cambioCorreo", () => ({ cambiarCorreoPorAdmin: mocks.correo }));
vi.mock("@/lib/empresas/nombreComercial", () => ({ cambiarNombreComercial: mocks.nombre }));

import { encodeId } from "@/lib/hash";
import { cambiarCorreoEmpresaAction, cambiarNombreComercialAction } from "./adminCuentaEmpresa";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sesion.mockResolvedValue({ userId: 2 });
});

describe("acciones del admin sobre la cuenta de una empresa (RN-EMP-16, DEC-045)", () => {
    it("RN-EMP-16 sin sesión o con un id inválido no llama a la regla", async () => {
        mocks.sesion.mockResolvedValueOnce(null);
        expect(await cambiarCorreoEmpresaAction(19, {})).toEqual({ error: "No autorizado." });
        expect(await cambiarNombreComercialAction(0, {})).toEqual({ error: "Empresa no válida." });
        expect(mocks.correo).not.toHaveBeenCalled();
        expect(mocks.nombre).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 el cambio de correo dice si salió el enlace para crear la contraseña", async () => {
        mocks.correo.mockResolvedValue({ correoNuevo: "rh@empresa.test", enlaceEnviado: true });
        expect(await cambiarCorreoEmpresaAction(19, { correoNuevo: "rh@empresa.test" })).toEqual({
            success: true, message: "Correo cambiado a rh@empresa.test. Le enviamos un enlace para crear su contraseña.",
        });
        expect(mocks.correo).toHaveBeenCalledWith(2, 19, { correoNuevo: "rh@empresa.test" });
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin/empresas/19");
        expect(mocks.revalidar).toHaveBeenCalledWith(`/perfil-publico-empresa/${encodeId(19)}`);

        mocks.correo.mockResolvedValue({ correoNuevo: "rh@empresa.test", enlaceEnviado: false });
        expect(await cambiarCorreoEmpresaAction(19, {})).toMatchObject({ success: true, message: expect.stringContaining("no se pudo enviar el enlace") });
    });

    it("RN-EMP-16 los errores de la regla se muestran tal cual; los inesperados, con un texto neutro", async () => {
        mocks.nombre.mockRejectedValue(new ErrorProcesoSeleccion("Escribe el motivo del cambio."));
        expect(await cambiarNombreComercialAction(19, {})).toEqual({ error: "Escribe el motivo del cambio." });
        mocks.correo.mockRejectedValue(new Error("base caída"));
        expect(await cambiarCorreoEmpresaAction(19, {})).toEqual({ error: "No se pudo cambiar el correo. Intenta de nuevo." });
        expect(mocks.error).toHaveBeenCalledOnce();
    });

    it("RN-EMP-16 el nombre comercial nuevo se ve en el catálogo y en las postulaciones", async () => {
        mocks.nombre.mockResolvedValue({ nombreComercial: "Empresa Dos" });
        expect(await cambiarNombreComercialAction(19, { nombreComercial: "Empresa Dos", motivo: "m" }))
            .toEqual({ success: true, message: "Nombre comercial cambiado." });
        expect(mocks.revalidar).toHaveBeenCalledWith("/vacantes");
        expect(mocks.revalidar).toHaveBeenCalledWith("/mis-postulaciones");
    });
});
