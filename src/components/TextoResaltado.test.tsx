// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import TextoResaltado from "./TextoResaltado";

const resaltado = (texto: string, buscado: string) =>
    render(<TextoResaltado texto={texto} buscado={buscado} className="marca" />).container.querySelector(".marca")?.textContent ?? null;

describe("TextoResaltado (DEC-089)", () => {
    it("resalta lo escrito aunque difiera en mayúsculas o acentos", () => {
        expect(resaltado("Repostería", "reposteri")).toBe("Reposterí");
        expect(resaltado("Node.js", ".JS")).toBe(".js");
    });

    it("si se encontró por un alias (no aparece literal), muestra el texto sin resaltar", () => {
        const { container } = render(<TextoResaltado texto="JavaScript" buscado="ecma" className="marca" />);
        expect(container.querySelector(".marca")).toBeNull();
        expect(container.textContent).toBe("JavaScript");
    });
});
