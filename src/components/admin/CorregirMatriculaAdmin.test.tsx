// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ corregir: vi.fn(), refresh: vi.fn(), error: vi.fn(), exito: vi.fn() }));

vi.mock("@/actions/adminCuentas", () => ({ corregirMatriculaAction: mocks.corregir }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.exito } }));

import CorregirMatriculaAdmin from "./CorregirMatriculaAdmin";

const props = { estudianteId: 42, matricula: "2300012345", historial: [], puedeCorregir: true };

function abrirYEscribir(matricula: string, motivo: string) {
    fireEvent.click(screen.getByRole("button", { name: /Corregir matrícula/ }));
    fireEvent.change(screen.getByLabelText(/Matrícula nueva/), { target: { value: matricula } });
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: motivo } });
}

describe("CorregirMatriculaAdmin (RN-CTA-20)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.corregir.mockResolvedValue({ success: true });
    });

    it("RN-CTA-20 sin el permiso, solo muestra la matrícula", () => {
        render(<CorregirMatriculaAdmin {...props} puedeCorregir={false} />);
        expect(screen.getByText("2300012345")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Corregir matrícula/ })).not.toBeInTheDocument();
    });

    it.each([
        ["con menos de 10 números", "23000", "Error de captura"],
        ["con la misma matrícula", "2300012345", "Error de captura"],
        ["sin motivo", "2300012399", "  "],
    ])("RN-CTA-20 no deja guardar %s", (_caso, matricula, motivo) => {
        render(<CorregirMatriculaAdmin {...props} />);
        abrirYEscribir(matricula, motivo);
        expect(screen.getByRole("button", { name: /Guardar matrícula/ })).toBeDisabled();
    });

    it("RN-CTA-20 guarda la matrícula nueva con su motivo y vuelve a pintar la ficha", async () => {
        render(<CorregirMatriculaAdmin {...props} />);
        abrirYEscribir("23000-123.99", "Error de captura");
        fireEvent.click(screen.getByRole("button", { name: /Guardar matrícula/ }));
        await waitFor(() => expect(mocks.corregir).toHaveBeenCalledWith(42, "2300012399", "Error de captura"));
        expect(mocks.exito).toHaveBeenCalledWith("Matrícula corregida.");
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("RN-CTA-20 si el servidor la rechaza, muestra el error y no cierra", async () => {
        mocks.corregir.mockResolvedValue({ error: "Esa matrícula ya la usa otra cuenta." });
        render(<CorregirMatriculaAdmin {...props} />);
        abrirYEscribir("2300012399", "Usurpada");
        fireEvent.click(screen.getByRole("button", { name: /Guardar matrícula/ }));
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Esa matrícula ya la usa otra cuenta."));
        expect(screen.getByRole("button", { name: /Guardar matrícula/ })).toBeInTheDocument();
    });

    it("RN-ADM-07 muestra quién corrigió la matrícula, cuándo y por qué", () => {
        render(<CorregirMatriculaAdmin {...props} historial={[{
            id: 1, fecha: "5 de noviembre de 2026", admin: "Rita Escolar", anterior: "2300012340", nueva: "2300012345", motivo: "Error de captura",
        }]} />);
        expect(screen.getByText("2300012340 → 2300012345")).toBeInTheDocument();
        expect(screen.getByText(/5 de noviembre de 2026 · Rita Escolar/)).toBeInTheDocument();
        expect(screen.getByText("Motivo: Error de captura")).toBeInTheDocument();
    });
});
