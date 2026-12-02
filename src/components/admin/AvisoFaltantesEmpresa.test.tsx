// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import AvisoFaltantesEmpresa from "./AvisoFaltantesEmpresa";

afterEach(cleanup);

describe("el «!» de lo que le falta a la empresa (DEC-091)", () => {
    it("DEC-091 sin nada que falte no se muestra", () => {
        const { container } = render(<AvisoFaltantesEmpresa faltantes={[]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("DEC-091 en la lista es una imagen que dice qué falta, una sola vez para el lector de pantalla", () => {
        render(<AvisoFaltantesEmpresa faltantes={["Logo de la empresa", "Autorización del contacto"]} />);

        const aviso = screen.getByRole("img", { name: "Le falta: Logo de la empresa, Autorización del contacto" });
        expect(aviso).toHaveAttribute("title", "Le falta: Logo de la empresa, Autorización del contacto");
        expect(screen.queryByText(/Le falta/)).not.toBeInTheDocument();
    });

    it("DEC-091 en la ficha el texto se ve", () => {
        render(<AvisoFaltantesEmpresa faltantes={["Logo de la empresa"]} conTexto />);
        expect(screen.getByText("Le falta: Logo de la empresa")).toBeVisible();
    });
});
