// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    solicitar: vi.fn(), reenviar: vi.fn(), cancelar: vi.fn(), confirmar: vi.fn(), refresh: vi.fn(), push: vi.fn(), exito: vi.fn(),
}));

vi.mock("@/actions/cuentaEmpresa", () => ({
    solicitarCambioCorreoAction: mocks.solicitar, reenviarCodigoCambioAction: mocks.reenviar,
    cancelarCambioCorreoAction: mocks.cancelar, confirmarCambioCorreoAction: mocks.confirmar,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, error: vi.fn() } }));

import CambioCorreoEmpresa from "./CambioCorreoEmpresa";

const contacto = { nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "", cargo: "Reclutadora" };
const enCurso = { correoNuevo: "nuevo@empresa.test", vencido: false, agotado: false };

describe("CambioCorreoEmpresa (RN-EMP-16)", () => {
    beforeEach(() => vi.resetAllMocks());

    it("RN-EMP-16 paso 1: pide el correo nuevo y la contraseña, y envía el código", async () => {
        mocks.solicitar.mockResolvedValue({ success: true, message: "Te enviamos un código a nuevo@empresa.test." });
        render(<CambioCorreoEmpresa correoActual="anterior@empresa.test" contacto={contacto} enCurso={null} />);
        fireEvent.click(screen.getByRole("button", { name: /Cambiar correo/ }));
        const enviar = screen.getByRole("button", { name: "Enviar código" });
        expect(enviar).toBeDisabled();

        fireEvent.change(screen.getByLabelText("Correo nuevo"), { target: { value: "nuevo@empresa.test" } });
        fireEvent.change(screen.getByLabelText("Tu contraseña actual"), { target: { value: "secreta" } });
        fireEvent.click(enviar);
        await waitFor(() => expect(mocks.exito).toHaveBeenCalledWith("Te enviamos un código a nuevo@empresa.test."));
        expect(mocks.solicitar).toHaveBeenCalledWith({ correoNuevo: "nuevo@empresa.test", password: "secreta" });
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("RN-EMP-16 muestra el error del servidor, como la espera de reenvío", async () => {
        mocks.solicitar.mockResolvedValue({ error: "Debes esperar 40 segundos antes de pedir otro código." });
        render(<CambioCorreoEmpresa correoActual="anterior@empresa.test" contacto={contacto} enCurso={null} />);
        fireEvent.click(screen.getByRole("button", { name: /Cambiar correo/ }));
        fireEvent.change(screen.getByLabelText("Correo nuevo"), { target: { value: "nuevo@empresa.test" } });
        fireEvent.change(screen.getByLabelText("Tu contraseña actual"), { target: { value: "secreta" } });
        fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Debes esperar 40 segundos");
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 paso 2: el código, los datos del responsable (ya llenos) y la declaración", async () => {
        mocks.confirmar.mockResolvedValue({ success: true, enlaceEnviado: true, message: "Listo: tu cuenta ahora usa nuevo@empresa.test. Te enviamos ahí un enlace para crear tu contraseña." });
        render(<CambioCorreoEmpresa correoActual="anterior@empresa.test" contacto={contacto} enCurso={enCurso} />);
        expect(screen.getByText("nuevo@empresa.test")).toBeInTheDocument();
        expect(screen.getByLabelText("Nombre(s)")).toHaveValue("Ana");
        expect(screen.getByLabelText("Cargo")).toHaveValue("Reclutadora");
        expect(screen.getByText(/se cierran todas las sesiones de la cuenta, también esta, y la contraseña actual deja de servir/)).toBeInTheDocument();
        expect(screen.getByText(/Te enviaremos a nuevo@empresa.test un enlace para crear la nueva y avisaremos a anterior@empresa.test/)).toBeInTheDocument();

        const confirmar = screen.getByRole("button", { name: "Confirmar cambio" });
        fireEvent.change(screen.getByLabelText("Código de 6 dígitos"), { target: { value: "12a3456" } });
        expect(screen.getByLabelText("Código de 6 dígitos")).toHaveValue("123456");
        expect(confirmar).toBeDisabled();
        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.change(screen.getByLabelText("Nombre(s)"), { target: { value: "Luis" } });
        fireEvent.click(confirmar);

        await waitFor(() => expect(mocks.confirmar).toHaveBeenCalledWith({
            codigo: "123456", nombre: "Luis", apellidoPaterno: "Pérez", apellidoMaterno: "", cargo: "Reclutadora", autorizado: true,
        }));
        // Se cerró también esta sesión: lleva a iniciar sesión, que explica cómo entrar
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/login?tipo=empresa&aviso=correo-cambiado"));
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 avisa si el código venció y deja reenviar o cancelar", async () => {
        mocks.reenviar.mockResolvedValue({ success: true, message: "Te enviamos un código nuevo a nuevo@empresa.test." });
        mocks.cancelar.mockResolvedValue({ success: true, message: "Cancelaste el cambio de correo." });
        render(<CambioCorreoEmpresa correoActual="anterior@empresa.test" contacto={contacto} enCurso={{ ...enCurso, vencido: true }} />);
        expect(screen.getByText("El código venció. Pide uno nuevo.")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Reenviar código" }));
        await waitFor(() => expect(mocks.exito).toHaveBeenCalledWith("Te enviamos un código nuevo a nuevo@empresa.test."));
        await waitFor(() => expect(screen.getByRole("button", { name: "Cancelar" })).toBeEnabled());
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
        await waitFor(() => expect(mocks.cancelar).toHaveBeenCalledOnce());
    });
});
