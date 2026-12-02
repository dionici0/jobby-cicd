// @vitest-environment jsdom
// DEC-095: los filtros del catálogo de la app usan los mismos parámetros que /vacantes y vuelven a la página 1.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push }),
    usePathname: () => "/m/vacantes",
    useSearchParams: () => new URLSearchParams("q=dev&page=3"),
}));

import { FiltrosVacantesSheet } from "./FiltrosVacantesSheet";

const MODALIDADES = [{ valor: "REMOTO", etiqueta: "Remoto" }, { valor: "PRESENCIAL", etiqueta: "Presencial" }];
const CONTRATOS = [{ valor: "ESTADIA", etiqueta: "Estadía" }];

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("FiltrosVacantesSheet (DEC-095)", () => {
    it("aplica modalidad y contrato con los parámetros de /vacantes, conserva la búsqueda y vuelve a la página 1", () => {
        render(<FiltrosVacantesSheet modalidades={MODALIDADES} contratos={CONTRATOS} />);
        fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
        expect(screen.getByRole("dialog", { name: "Filtrar vacantes" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Remoto" }));
        fireEvent.click(screen.getByRole("button", { name: "Estadía" }));
        fireEvent.click(screen.getByRole("button", { name: "Aplicar filtros" }));
        expect(mocks.push).toHaveBeenCalledWith("/m/vacantes?q=dev&modalidad=REMOTO&tipo_contrato=ESTADIA");
    });

    it("muestra cuántos filtros hay activos y «Limpiar» los quita", () => {
        render(<FiltrosVacantesSheet modalidades={MODALIDADES} contratos={CONTRATOS} modalidadActual="REMOTO" contratoActual="ESTADIA" />);
        expect(screen.getByRole("button", { name: "Filtros" }).textContent).toContain("2");
        fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
        fireEvent.click(screen.getByRole("button", { name: "Limpiar" }));
        expect(mocks.push).toHaveBeenCalledWith("/m/vacantes?q=dev");
    });
});
