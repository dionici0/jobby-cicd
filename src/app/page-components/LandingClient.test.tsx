// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/image", () => ({ default: () => null }));

import LandingClient from "./LandingClient";

describe("portada", () => {
    it("DEC-086 (HZ-82, HZ-114) no muestra cifras inventadas ni promesas que Joby no cumple", () => {
        const { container } = render(<LandingClient />);
        const texto = container.textContent ?? "";

        for (const frase of [
            "1,200", "Convenio institucional", "Estadía garantizada", "más grande del estado", "servicio social",
            "nsignia", "Ley Federal", "expediente oficial", "aprender",
        ]) {
            expect(texto).not.toContain(frase);
        }
    });

    it("DEC-086 (PM 2026-11-26) no tiene la fila de indicadores", () => {
        render(<LandingClient />);

        for (const etiqueta of ["Estudiantes registrados", "Vacantes abiertas", "Tipos de vacante", "Modalidades de trabajo", "Empresas revisadas por la UT"]) {
            expect(screen.queryByText(etiqueta)).not.toBeInTheDocument();
        }
    });

    it("las carreras buscan una palabra que aparece en las vacantes, no el nombre completo", () => {
        render(<LandingClient />);

        fireEvent.click(screen.getByRole("button", { name: "Desarrollo y Gestión de Software" }));
        expect(push).toHaveBeenLastCalledWith("/vacantes?q=Software");
        fireEvent.click(screen.getByRole("button", { name: "Ing. de Software" }));
        expect(push).toHaveBeenLastCalledWith("/vacantes?q=Software");
        fireEvent.click(screen.getByRole("button", { name: "Lic. en Negocios" }));
        expect(push).toHaveBeenLastCalledWith("/vacantes?q=Mercadotecnia");
    });

    it("la tarjeta de privacidad lleva al aviso de privacidad", () => {
        render(<LandingClient />);

        expect(screen.getByRole("link", { name: /Lee el aviso de privacidad/ })).toHaveAttribute("href", "/aviso-de-privacidad");
    });
});
