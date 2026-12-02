// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ iniciarIntencion: vi.fn(), push: vi.fn() }));

vi.mock("@/actions/intentPostulacion", () => ({ iniciarIntencionPostularAction: mocks.iniciarIntencion }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

import ProfileWarningModal from "./ProfileWarningModal";
import { REQUISITOS_PARA_POSTULAR } from "@/lib/perfilEstudiante";

describe("ProfileWarningModal", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.iniciarIntencion.mockResolvedValue({ success: true, vacanteId: 3 });
    });

    it("RN-CTA-16 \"Completar mi Perfil\" guarda la vacante para regresar a ella al terminar (HZ-39)", async () => {
        const vacante = "/perfil-publico-empresa/abc?vacante=xyz";
        render(<ProfileWarningModal vacanteId={3} redirect={vacante} onClose={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: /completar mi perfil/i }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/perfil"));
        expect(mocks.iniciarIntencion).toHaveBeenCalledWith({ vacanteId: 3, redirect: vacante, regresarAlCompletar: true });
    });

    it("RN-CTA-16 si no se pudo guardar la vacante, igual lleva a completar el perfil", async () => {
        mocks.iniciarIntencion.mockRejectedValue(new Error("sin red"));
        render(<ProfileWarningModal vacanteId={3} redirect="/v/abc" onClose={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: /completar mi perfil/i }));
        await waitFor(() => expect(mocks.push).toHaveBeenCalledWith("/perfil"));
    });

    it("RN-POS-02 enumera solo lo que le falta y no pide el perfil al 100%", () => {
        render(<ProfileWarningModal vacanteId={3} redirect="/v/abc" faltantes={["Biografía", "CV"]} onClose={vi.fn()} />);
        const lista = screen.getAllByRole("listitem").map((item) => item.textContent);
        expect(lista).toEqual(["Biografía", "CV"]);
        expect(screen.queryByText(/100\s?%/)).not.toBeInTheDocument();
        expect(screen.queryByText(/foto de perfil/i)).not.toBeInTheDocument();
    });

    it("RN-POS-02 sin saber qué falta, muestra los cuatro requisitos que revisa el servidor", () => {
        render(<ProfileWarningModal vacanteId={3} redirect="/v/abc" onClose={vi.fn()} />);
        expect(screen.getAllByRole("listitem").map((item) => item.textContent))
            .toEqual(REQUISITOS_PARA_POSTULAR.map((r) => r.etiqueta));
    });
});
