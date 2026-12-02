// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/actions/comunidad/perfil", () => ({ actualizarConfiguracionComunidadAction: vi.fn(async () => ({ success: true })) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ToggleComunidad } from "./ToggleComunidad";
import { actualizarConfiguracionComunidadAction } from "@/actions/comunidad/perfil";

describe("ToggleComunidad de la app (HZ-109)", () => {
    it("HZ-109 manda solo «Permitir publicar»: ya no borra la presentación ni apaga las propuestas", async () => {
        render(<ToggleComunidad initialValue={true} />);

        fireEvent.click(screen.getByRole("button", { name: /Permitir publicar en comunidad/ }));

        await waitFor(() => expect(actualizarConfiguracionComunidadAction).toHaveBeenCalledWith({ presenciaSocialActiva: false }));
    });
});
