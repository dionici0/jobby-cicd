// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/actions/smartwatch", () => ({
    vincularRelojAction: vi.fn(),
    desvincularRelojAction: vi.fn(),
}));
vi.mock("./SeccionDatosPersonales", () => ({ default: () => <div>Datos personales</div> }));
vi.mock("./SeccionSeguridad", () => ({ default: () => <div>Seguridad</div> }));
vi.mock("./SeccionSuspension", () => ({ default: () => <div>Suspensión</div> }));

import FormConfiguracion from "./FormConfiguracion";

const estudiante = {
    nombre: "Ana",
    apellidoPaterno: "Pérez",
    apellidoMaterno: null,
    matricula: "20260001",
    carreraId: 1,
    nombre_modificado_at: null,
    cambio_carrera_usado: false,
    periodo_academico: 3,
    estatus_academico: "ACTIVO" as const,
};

describe("FormConfiguracion con el interruptor del reloj", () => {
    it("RN-GEN-01 con el reloj apagado no muestra la sección Reloj Inteligente", () => {
        render(<FormConfiguracion estudiante={estudiante} carreras={[]} relojDisponible={false} />);

        expect(screen.queryByText("Reloj Inteligente")).not.toBeInTheDocument();
        expect(screen.queryByText("Vincular Smartwatch")).not.toBeInTheDocument();
        expect(screen.getByText("Datos personales")).toBeInTheDocument();
        expect(screen.getByText("Suspensión")).toBeInTheDocument();
    });

    it("RN-GEN-01 con el reloj encendido muestra la sección Reloj Inteligente, como hoy", () => {
        render(<FormConfiguracion estudiante={estudiante} carreras={[]} relojDisponible />);

        expect(screen.getByRole("button", { name: /Reloj Inteligente/ })).toBeInTheDocument();
    });
});
