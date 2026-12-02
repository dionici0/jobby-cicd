// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/actions/cv", () => ({ uploadCVAction: vi.fn(), deleteCVAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("./ImportarCVModal", () => ({ default: () => <div>Modal de importar</div> }));
// MagicCVBuilder se carga con next/dynamic; el doble solo muestra si recibió el asistente.
vi.mock("next/dynamic", () => ({
    default: () =>
        function MagicCVBuilderDoble({ asistenteDisponible }: { asistenteDisponible: boolean }) {
            return <div>{asistenteDisponible ? "Builder con asistente" : "Builder sin asistente"}</div>;
        },
}));

import GestionCV from "./GestionCV";

describe("GestionCV con el interruptor del CV con IA", () => {
    it("RN-GEN-02 sin CV y con la IA apagada oculta importar con IA y deja subir el PDF y el Magic Resume", () => {
        render(<GestionCV cvUrl={null} cvIaDisponible={false} />);

        expect(screen.queryByRole("button", { name: /Importar datos desde mi CV con IA/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Generar Magic Resume con mis datos/ })).toBeInTheDocument();
        expect(screen.getByText("Haz clic o arrastra tu PDF")).toBeInTheDocument();
    });

    it("RN-GEN-02 con CV y con la IA apagada oculta Importar datos desde CV y deja el Magic Resume", () => {
        render(<GestionCV cvUrl="/api/cv/perfil" cvIaDisponible={false} />);

        expect(screen.queryByRole("button", { name: /Importar datos desde CV/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Generar Magic Resume/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Ver PDF/ })).toBeInTheDocument();
    });

    it("RN-GEN-02 con la IA apagada abre el Magic Resume sin el asistente", async () => {
        const user = userEvent.setup();
        render(<GestionCV cvUrl={null} cvIaDisponible={false} />);

        await user.click(screen.getByRole("button", { name: /Generar Magic Resume con mis datos/ }));

        expect(screen.getByText("Builder sin asistente")).toBeInTheDocument();
    });

    it("RN-GEN-02 con la IA encendida muestra los botones de importar, como hoy", async () => {
        const user = userEvent.setup();
        const { unmount } = render(<GestionCV cvUrl={null} cvIaDisponible />);

        await user.click(screen.getByRole("button", { name: /Importar datos desde mi CV con IA/ }));
        expect(screen.getByText("Modal de importar")).toBeInTheDocument();
        unmount();

        render(<GestionCV cvUrl="/api/cv/perfil" cvIaDisponible />);
        expect(screen.getByRole("button", { name: /Importar datos desde CV/ })).toBeInTheDocument();
    });

    it("RN-GEN-02 con la IA encendida abre el Magic Resume con el asistente", async () => {
        const user = userEvent.setup();
        render(<GestionCV cvUrl={null} cvIaDisponible />);

        await user.click(screen.getByRole("button", { name: /Generar Magic Resume con mis datos/ }));

        expect(screen.getByText("Builder con asistente")).toBeInTheDocument();
    });
});

describe("GestionCV abre el CV por su dirección (RN-POS-05)", () => {
    it("RN-POS-05 Ver PDF abre la dirección del CV del perfil en otra pestaña", async () => {
        const abrir = vi.spyOn(window, "open").mockReturnValue(null);
        const user = userEvent.setup();
        render(<GestionCV cvUrl="/api/cv/perfil" cvIaDisponible={false} />);
        await user.click(screen.getByRole("button", { name: /Ver PDF/ }));
        expect(abrir).toHaveBeenCalledWith("/api/cv/perfil", "_blank", "noopener,noreferrer");
        abrir.mockRestore();
    });
});
