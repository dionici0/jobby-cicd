import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(), revalidar: vi.fn(), error: vi.fn(),
    solicitar: vi.fn(), reenviar: vi.fn(), cancelar: vi.fn(), confirmar: vi.fn(),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/logger", () => ({ logger: { error: mocks.error } }));
vi.mock("@/lib/empresas/cambioCorreo", () => ({
    solicitarCambioCorreo: mocks.solicitar, reenviarCodigoCambio: mocks.reenviar,
    cancelarCambioCorreo: mocks.cancelar, confirmarCambioCorreo: mocks.confirmar,
}));

import {
    cancelarCambioCorreoAction, confirmarCambioCorreoAction, reenviarCodigoCambioAction, solicitarCambioCorreoAction,
} from "./cuentaEmpresa";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue({ id: 7, empresa: { id: 19 } });
});

describe("acciones de «Cuenta» de la empresa (RN-EMP-16)", () => {
    it("RN-EMP-16 sin una sesión de empresa no hace nada", async () => {
        mocks.usuario.mockResolvedValue(null);
        for (const accion of [() => solicitarCambioCorreoAction({}), reenviarCodigoCambioAction, cancelarCambioCorreoAction, () => confirmarCambioCorreoAction({})]) {
            expect(await accion()).toEqual({ error: "No autorizado" });
        }
        expect(mocks.usuario).toHaveBeenCalledWith({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false });
        expect(mocks.solicitar).not.toHaveBeenCalled();
        expect(mocks.confirmar).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 pedir el código devuelve a dónde se envió o el error con la espera", async () => {
        mocks.solicitar.mockResolvedValue({ ok: true, correoNuevo: "nuevo@empresa.test" });
        expect(await solicitarCambioCorreoAction({ correoNuevo: "nuevo@empresa.test", password: "x" }))
            .toEqual({ success: true, message: "Te enviamos un código a nuevo@empresa.test." });
        expect(mocks.solicitar).toHaveBeenCalledWith(7, { correoNuevo: "nuevo@empresa.test", password: "x" });

        mocks.solicitar.mockResolvedValue({ ok: false, error: "Debes esperar 40 segundos antes de pedir otro código.", tiempoRestante: 40 });
        expect(await solicitarCambioCorreoAction({})).toEqual({ error: "Debes esperar 40 segundos antes de pedir otro código.", tiempoRestante: 40 });
    });

    it("RN-EMP-16 al confirmar dice a dónde llegó el enlace para crear la contraseña", async () => {
        mocks.confirmar.mockResolvedValue({ ok: true, correoNuevo: "nuevo@empresa.test", enlaceEnviado: true });
        expect(await confirmarCambioCorreoAction({ codigo: "123456" }))
            .toEqual({ success: true, enlaceEnviado: true, message: "Listo: tu cuenta ahora usa nuevo@empresa.test. Te enviamos ahí un enlace para crear tu contraseña." });
        expect(mocks.revalidar).toHaveBeenCalledWith("/empresa", "layout");

        mocks.confirmar.mockResolvedValue({ ok: true, correoNuevo: "nuevo@empresa.test", enlaceEnviado: false });
        expect(await confirmarCambioCorreoAction({ codigo: "123456" }))
            .toMatchObject({ success: true, message: expect.stringContaining("Usa «¿Olvidaste tu contraseña?» con tu correo nuevo") });
    });

    it("un código equivocado devuelve el error tal cual", async () => {
        mocks.confirmar.mockResolvedValue({ ok: false, error: "El código no es correcto. Te quedan 3 intentos." });
        expect(await confirmarCambioCorreoAction({})).toEqual({ error: "El código no es correcto. Te quedan 3 intentos." });
    });

    it("un fallo inesperado se registra y responde un texto neutro", async () => {
        mocks.confirmar.mockRejectedValue(new Error("base caída"));
        expect(await confirmarCambioCorreoAction({})).toEqual({ error: "No se pudo completar el cambio. Intenta de nuevo." });
        expect(mocks.error).toHaveBeenCalledOnce();
        mocks.cancelar.mockResolvedValue(undefined);
        expect(await cancelarCambioCorreoAction()).toEqual({ success: true, message: "Cancelaste el cambio de correo." });
        mocks.reenviar.mockResolvedValue({ ok: true, correoNuevo: "nuevo@empresa.test" });
        expect(await reenviarCodigoCambioAction()).toEqual({ success: true, message: "Te enviamos un código nuevo a nuevo@empresa.test." });
    });
});
