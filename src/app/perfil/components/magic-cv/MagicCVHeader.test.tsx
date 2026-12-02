// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MagicCVHeader, type MagicCVHeaderProps } from "./MagicCVHeader";

function crearProps(cambios: Partial<MagicCVHeaderProps> = {}): MagicCVHeaderProps {
    return {
        autoSaveStatus: "idle",
        hasUnsavedChanges: false,
        saving: false,
        asistenteDisponible: true,
        showAssistant: false,
        onToggleAssistant: vi.fn(),
        onClose: vi.fn(),
        onManualSave: vi.fn(),
        ...cambios,
    };
}

describe("MagicCVHeader con el interruptor del CV con IA", () => {
    it("RN-GEN-02 con la IA apagada no muestra Asistente y deja Exportar PDF", () => {
        render(<MagicCVHeader {...crearProps({ asistenteDisponible: false })} />);

        expect(screen.queryByRole("button", { name: /Asistente/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Exportar PDF/ })).toBeInTheDocument();
    });

    it("RN-GEN-02 con la IA encendida muestra Asistente, como hoy", async () => {
        const user = userEvent.setup();
        const props = crearProps();
        render(<MagicCVHeader {...props} />);

        await user.click(screen.getByRole("button", { name: /Asistente/ }));

        expect(props.onToggleAssistant).toHaveBeenCalledTimes(1);
    });
});
