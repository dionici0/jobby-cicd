// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ guardar: vi.fn(), push: vi.fn(), error: vi.fn(), exito: vi.fn() }));

vi.mock("@/actions/perfilEmpresa", () => ({ guardarTelefonoEmpresa: mocks.guardar }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.exito } }));

import FormTelefonoEmpresa from "./FormTelefonoEmpresa";

describe("FormTelefonoEmpresa (RN-EMP-11)", () => {
    beforeEach(() => vi.resetAllMocks());

    it("RN-EMP-11 guarda solo el teléfono y sigue al Paso 3", async () => {
        mocks.guardar.mockResolvedValue({ success: true });
        render(<FormTelefonoEmpresa telefonoInicial="9831234567" />);
        fireEvent.change(screen.getByLabelText(/Teléfono de contacto/), { target: { value: "9837654321" } });
        fireEvent.click(screen.getByRole("button", { name: /Guardar y Continuar/ }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/empresa/perfil-empresa/editar/paso-3"));
        expect(mocks.guardar).toHaveBeenCalledExactlyOnceWith({ telefono_contacto: "9837654321" });
    });

    it("no envía un teléfono que no tiene 10 dígitos", () => {
        render(<FormTelefonoEmpresa telefonoInicial="" />);
        fireEvent.change(screen.getByLabelText(/Teléfono de contacto/), { target: { value: "123" } });
        fireEvent.click(screen.getByRole("button", { name: /Guardar y Continuar/ }));
        expect(screen.getByRole("alert")).toHaveTextContent("El teléfono debe tener 10 dígitos.");
        expect(mocks.guardar).not.toHaveBeenCalled();
    });

    it("muestra el error del servidor y no avanza", async () => {
        mocks.guardar.mockResolvedValue({ error: "No se pudo guardar el teléfono." });
        render(<FormTelefonoEmpresa telefonoInicial="9831234567" />);
        fireEvent.click(screen.getByRole("button", { name: /Guardar y Continuar/ }));
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("No se pudo guardar el teléfono."));
        expect(mocks.push).not.toHaveBeenCalled();
    });
});
