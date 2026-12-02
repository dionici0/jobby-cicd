// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ enviar: vi.fn(), error: vi.fn(), exito: vi.fn(), cargando: vi.fn(), cerrar: vi.fn() }));

vi.mock("@/actions/soporte", () => ({ enviarConsultaSoporteAction: mocks.enviar }));
vi.mock("@/components/PublicHelpCenter", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.exito, loading: mocks.cargando, dismiss: mocks.cerrar } }));

import CentroAyudaPage from "./page";

function llenar() {
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana López" } });
    fireEvent.change(screen.getByLabelText("Correo de contacto"), { target: { value: "ana@gmail.com" } });
    fireEvent.change(screen.getByLabelText("¿Cuál es tu perfil?"), { target: { value: "EMPRESA" } });
    fireEvent.change(screen.getByLabelText("Mensaje"), { target: { value: "Mi empresa fue rechazada, ¿qué hago?" } });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.enviar.mockResolvedValue({ ok: true });
});

describe("Centro de ayuda (RN-NOT-10)", () => {
    it("RN-NOT-10 envía la consulta con el campo trampa vacío y confirma que la recibió", async () => {
        render(<CentroAyudaPage />);
        llenar();
        fireEvent.click(screen.getByRole("button", { name: /Enviar consulta/ }));
        await waitFor(() => expect(screen.getByText("Tu consulta fue registrada.")).toBeInTheDocument());
        expect(mocks.enviar).toHaveBeenCalledWith({
            nombre: "Ana López", correo: "ana@gmail.com", tipoPersona: "EMPRESA",
            mensaje: "Mi empresa fue rechazada, ¿qué hago?", sitioWeb: "",
        });
    });

    it("propuesta (KAN-44) el campo trampa no se ve ni se alcanza con el teclado", () => {
        const { container } = render(<CentroAyudaPage />);
        const trampa = container.querySelector<HTMLInputElement>('input[name="campo_extra_x"]')!;
        expect(trampa).toHaveAttribute("tabindex", "-1");
        expect(trampa).toHaveAttribute("autocomplete", "off");
        expect(trampa.closest('[aria-hidden="true"]')).not.toBeNull();
    });

    it("DEC-066 al pasar el límite muestra el mensaje con la espera y el formulario sigue ahí", async () => {
        mocks.enviar.mockResolvedValue({ ok: false, error: "Ya recibimos 3 consultas de este correo. Podrás enviar otra en 4 horas." });
        render(<CentroAyudaPage />);
        llenar();
        fireEvent.click(screen.getByRole("button", { name: /Enviar consulta/ }));
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Ya recibimos 3 consultas de este correo. Podrás enviar otra en 4 horas."));
        expect(screen.queryByText("Tu consulta fue registrada.")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Mensaje")).toHaveValue("Mi empresa fue rechazada, ¿qué hago?");
    });
});
