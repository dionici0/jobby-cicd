// @vitest-environment jsdom
// DEC-090: con las acreditaciones apagadas, la sección de experiencias del perfil muestra solo la trayectoria laboral.
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/actions/experiencias/gestion", () => ({ eliminarExperienciaAction: vi.fn() }));
vi.mock("@/actions/experiencias/acreditaciones", () => ({ recordarAcreditacionEmpresaAction: vi.fn() }));
vi.mock("@/actions/experiencias/publicacion", () => ({ retirarTarjetaLogroAction: vi.fn() }));
vi.mock("@/components/empresa/ModalCrearTestimonio", () => ({ default: () => null }));
vi.mock("./ModalCompartirInsignia", () => ({ ModalCompartirInsignia: () => null }));
vi.mock("./ModalExperiencia", () => ({ ModalExperiencia: () => null }));

import { SeccionExperiencias } from "./SeccionExperiencias";

const declarada = {
    id: 1, puestoFuncion: "Cajera", tipo: "EMPLEO_FORMAL", fechaInicio: "2025-01-01", fechaFin: "2025-06-01", esActual: false,
    habilidades: [], version: 1, estatusConfirmacion: "DECLARADA", compartidaEnMuro: false, empresaNombreExterno: "Tienda",
    confirmaciones: [],
};

afterEach(cleanup);

describe("SeccionExperiencias (DEC-090)", () => {
    it("DEC-090 apagadas (por defecto): solo la trayectoria, sin insignias ni la etiqueta «Declarada»", () => {
        render(<SeccionExperiencias experienciasIniciales={[declarada]} />);

        expect(screen.queryByText("Insignias y Estadías Verificadas")).toBeNull();
        expect(screen.queryByText("Declarada")).toBeNull();
        expect(screen.getByText("Trayectoria Laboral")).toBeInTheDocument();
        expect(screen.getByText("Cajera")).toBeInTheDocument();
    });

    it("DEC-090 encendidas aparecen las insignias y la etiqueta «Declarada»", () => {
        render(<SeccionExperiencias experienciasIniciales={[declarada]} acreditacionesDisponibles />);

        expect(screen.getByText("Insignias y Estadías Verificadas")).toBeInTheDocument();
        expect(screen.getByText("Declarada")).toBeInTheDocument();
    });
});
