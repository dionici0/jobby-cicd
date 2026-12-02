// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ marcar: vi.fn(), regresar: vi.fn(), refresh: vi.fn(), error: vi.fn(), exito: vi.fn() }));

vi.mock("@/actions/adminConsultas", () => ({
    marcarConsultaAtendidaAction: mocks.marcar, regresarConsultaAPendientesAction: mocks.regresar,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.exito } }));

import AccionesConsulta from "./AccionesConsulta";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.marcar.mockResolvedValue({ success: true });
    mocks.regresar.mockResolvedValue({ success: true });
});

describe("AccionesConsulta (RN-NOT-10)", () => {
    it("RN-NOT-10 una pendiente se marca como atendida y la bandeja se pone al día", async () => {
        render(<AccionesConsulta consultaId={41} atendida={false} />);
        fireEvent.click(screen.getByRole("button", { name: "Marcar como atendida" }));
        await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
        expect(mocks.marcar).toHaveBeenCalledWith(41);
        expect(mocks.exito).toHaveBeenCalledWith("Consulta marcada como atendida.");
    });

    it("RN-NOT-10 una atendida se puede regresar a pendientes (PM, 2026-11-23)", async () => {
        render(<AccionesConsulta consultaId={41} atendida />);
        fireEvent.click(screen.getByRole("button", { name: "Regresar a pendientes" }));
        await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
        expect(mocks.regresar).toHaveBeenCalledWith(41);
        expect(mocks.exito).toHaveBeenCalledWith("La consulta regresó a pendientes.");
    });

    it("RN-NOT-10 si otro admin se adelantó, muestra el error y también pone al día la bandeja", async () => {
        mocks.marcar.mockResolvedValue({ error: "Esta consulta ya estaba marcada como atendida." });
        render(<AccionesConsulta consultaId={41} atendida={false} />);
        fireEvent.click(screen.getByRole("button", { name: "Marcar como atendida" }));
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Esta consulta ya estaba marcada como atendida."));
        expect(mocks.refresh).toHaveBeenCalled();
        expect(mocks.exito).not.toHaveBeenCalled();
    });
});
