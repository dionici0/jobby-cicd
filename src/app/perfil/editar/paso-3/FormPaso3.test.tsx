// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/actions/perfil", () => ({ guardarPaso3: vi.fn() }));
vi.mock("@/actions/cv", () => ({ uploadCVAction: vi.fn(), deleteCVAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/app/perfil/components/ImportarCVModal", () => ({ default: () => null }));

import FormPaso3 from "./FormPaso3";

const valoresIniciales = { linkedin: "", github: "" };

describe("paso 3 del perfil con el interruptor del CV con IA", () => {
    it("RN-GEN-02 con la IA apagada no muestra importar y deja subir el PDF y el Magic Resume", () => {
        render(<FormPaso3 valoresIniciales={valoresIniciales} isTech={false} cvUrl={null} cvIaDisponible={false} />);

        expect(screen.queryByRole("button", { name: /Importar datos desde mi CV con IA/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Generar Magic Resume con mis datos/ })).toBeInTheDocument();
        expect(screen.getByText("Haz clic o arrastra tu PDF")).toBeInTheDocument();
    });

    it("RN-GEN-02 con la IA encendida muestra importar, como hoy", () => {
        render(<FormPaso3 valoresIniciales={valoresIniciales} isTech={false} cvUrl={null} cvIaDisponible />);

        expect(screen.getByRole("button", { name: /Importar datos desde mi CV con IA/ })).toBeInTheDocument();
    });
});
