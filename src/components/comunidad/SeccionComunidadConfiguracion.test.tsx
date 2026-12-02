// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ guardar: vi.fn(async () => ({ success: true, mensaje: "Listo" })) }));
vi.mock("@/actions/comunidad/perfil", () => ({ actualizarConfiguracionComunidadAction: mocks.guardar }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import SeccionComunidadConfiguracion from "./SeccionComunidadConfiguracion";

describe("Configuración de comunidad (RN-GEN-03, PM 2026-11-20)", () => {
    it("RN-GEN-03 ya no tiene «Visibilidad Pública en Internet»: lo público lo decide «Compartir mi Perfil»", async () => {
        render(<SeccionComunidadConfiguracion perfilInicial={{ presenciaSocialActiva: true, permitirPropuestas: false, biografiaCorta: null }} />);

        expect(screen.queryByText("Visibilidad Pública en Internet")).not.toBeInTheDocument();
        expect(screen.queryByText(/matrícula y CV nunca se exponen/)).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: /Guardar Preferencias de Comunidad/ }));
        await waitFor(() => expect(mocks.guardar).toHaveBeenCalledWith({
            presenciaSocialActiva: true, permitirPropuestas: false, biografiaCorta: null,
        }));
    });
});
