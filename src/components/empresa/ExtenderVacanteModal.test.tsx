// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getMaximaFechaCierreVacanteString, getMinimaFechaCierreVacanteString, textoRangoFechaCierre } from "@/lib/vacanteFechaLimite";

vi.mock("@/actions/vacantes", () => ({ extenderVacanteAction: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ExtenderVacanteModal from "./ExtenderVacanteModal";

describe("ExtenderVacanteModal", () => {
    it("RN-VAC-11 el calendario va de mañana a 90 días y lo dice", () => {
        render(<ExtenderVacanteModal vacante={{ id: 5, titulo: "Prácticas" }} onSuccess={vi.fn()} onCancel={vi.fn()} />);
        const fecha = screen.getByLabelText("Nueva fecha de cierre *");
        expect(fecha).toHaveAttribute("min", getMinimaFechaCierreVacanteString());
        expect(fecha).toHaveAttribute("max", getMaximaFechaCierreVacanteString());
        expect(fecha).toHaveValue(getMinimaFechaCierreVacanteString());
        expect(screen.getByText(new RegExp(textoRangoFechaCierre().replace(/[().]/g, "\\$&")))).toBeInTheDocument();
    });
});
