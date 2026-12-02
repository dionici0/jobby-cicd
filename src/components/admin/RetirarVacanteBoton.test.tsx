// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ retirar: vi.fn(), refresh: vi.fn(), error: vi.fn(), exito: vi.fn() }));

vi.mock("@/actions/adminVacantes", () => ({ retirarVacanteAction: mocks.retirar }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.exito } }));

import RetirarVacanteBoton from "./RetirarVacanteBoton";

const props = { vacanteId: 3, titulo: "Prácticas de soporte", empresa: "Empresa Uno", pendientes: 3 };

function abrir() {
    fireEvent.click(screen.getByRole("button", { name: /Retirar/ }));
}

describe("RetirarVacanteBoton (RN-VAC-12, RN-ADM-06)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.retirar.mockResolvedValue({ success: true, message: "Vacante retirada. 3 candidatos recibieron «No seleccionada»." });
    });

    it("RN-VAC-12 la confirmación explica que es definitivo y qué reciben los candidatos y la empresa", () => {
        render(<RetirarVacanteBoton {...props} />);
        abrir();
        expect(screen.getByText(/Es definitivo: la vacante queda cerrada y la empresa no puede reabrirla/)).toBeInTheDocument();
        expect(screen.getByText(/Sus 3 candidatos que esperan respuesta recibirán «No seleccionada», también los que se postularon hace menos de 5 minutos/)).toBeInTheDocument();
        expect(screen.getByText(/«La vacante ya no está disponible. Te invitamos a seguir postulando.»/)).toBeInTheDocument();
        expect(screen.getByText("Los candidatos que la empresa ya seleccionó no cambian.")).toBeInTheDocument();
        expect(screen.getByText("La empresa recibe un correo con el motivo y lo ve en el detalle de la vacante.")).toBeInTheDocument();
    });

    it("sin candidatos pendientes lo dice", () => {
        render(<RetirarVacanteBoton {...props} pendientes={0} />);
        abrir();
        expect(screen.getByText("Hoy no tiene candidatos esperando respuesta.")).toBeInTheDocument();
    });

    it("RN-VAC-12 sin motivo no deja confirmar", () => {
        render(<RetirarVacanteBoton {...props} />);
        abrir();
        expect(screen.getByRole("button", { name: "Sí, retirar" })).toBeDisabled();
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "   " } });
        expect(screen.getByRole("button", { name: "Sí, retirar" })).toBeDisabled();
    });

    it("RN-VAC-12 con motivo retira, avisa y vuelve a pintar la lista", async () => {
        render(<RetirarVacanteBoton {...props} />);
        abrir();
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Oferta engañosa" } });
        fireEvent.click(screen.getByRole("button", { name: "Sí, retirar" }));
        await waitFor(() => expect(mocks.retirar).toHaveBeenCalledWith(3, "Oferta engañosa"));
        expect(mocks.exito).toHaveBeenCalledWith("Vacante retirada. 3 candidatos recibieron «No seleccionada».");
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("si el servidor lo rechaza, muestra el error, no cierra y pone la lista al día (revisión de KAN-46)", async () => {
        mocks.retirar.mockResolvedValue({ error: "Esta vacante ya está concluida y no se puede retirar." });
        render(<RetirarVacanteBoton {...props} />);
        abrir();
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Oferta engañosa" } });
        fireEvent.click(screen.getByRole("button", { name: "Sí, retirar" }));
        await waitFor(() => expect(mocks.error).toHaveBeenCalled());
        expect(screen.getByRole("button", { name: "Sí, retirar" })).toBeInTheDocument();
        expect(mocks.error).toHaveBeenCalledWith("Esta vacante ya está concluida y no se puede retirar.");
        // Si otro admin o la empresa ya la cerró, la fila deja de ofrecer «Retirar»
        expect(mocks.refresh).toHaveBeenCalled();
        expect(mocks.exito).not.toHaveBeenCalled();
    });
});
