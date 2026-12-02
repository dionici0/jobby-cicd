// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ corregir: vi.fn(), refresh: vi.fn(), exito: vi.fn(), error: vi.fn() }));
vi.mock("@/actions/adminCuentaEmpresa", () => ({ corregirDatosEmpresaAction: mocks.corregir }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, error: mocks.error } }));

import CorreccionDatosEmpresaAdmin from "./CorreccionDatosEmpresaAdmin";

const VISTA = "2026-11-01T12:00:00.000Z";
const datos = {
    estado: "Quintana Roo", municipio: "Othón P. Blanco", nombre: "Ana", apellidoPaterno: "Paz", apellidoMaterno: "",
    cargo_contacto: "Reclutadora", telefono_contacto: "9831234567",
};

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("corrección directa de ubicación y contacto (DEC-092)", () => {
    it("DEC-092 muestra los datos de hoy y recuerda que el RFC y la razón social no se corrigen aquí", () => {
        render(<CorreccionDatosEmpresaAdmin empresaId={19} datos={datos} vistaAt={VISTA} puedeCorregir motivoNoCorregible={null} />);

        expect(screen.getByRole("region", { name: "Ubicación y contacto" })).toHaveTextContent("Othón P. Blanco, Quintana Roo");
        expect(screen.getByText("Ana Paz · Reclutadora · 9831234567")).toBeInTheDocument();
        expect(screen.getByText(/El RFC y la razón social no se corrigen aquí/)).toBeInTheDocument();
    });

    it("DEC-092 pide motivo y, si cambia la persona de contacto, que confirme que lo habló con la empresa", async () => {
        mocks.corregir.mockResolvedValue({ success: true, message: "Datos corregidos. La empresa recibió un aviso." });
        render(<CorreccionDatosEmpresaAdmin empresaId={19} datos={datos} vistaAt={VISTA} puedeCorregir motivoNoCorregible={null} />);

        fireEvent.click(screen.getByRole("button", { name: "Corregir ubicación y contacto" }));
        const guardar = screen.getByRole("button", { name: "Guardar corrección" });
        expect(guardar).toBeDisabled();
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();

        fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Luis" } });
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Cambió el responsable" } });
        expect(guardar).toBeDisabled();
        fireEvent.click(screen.getByRole("checkbox", { name: /Confirmé con la empresa/ }));
        fireEvent.click(guardar);

        await waitFor(() => expect(mocks.corregir).toHaveBeenCalledWith(19, expect.objectContaining({
            nombre: "Luis", motivo: "Cambió el responsable", confirmado: true, municipio: "Othón P. Blanco", vistaAt: VISTA,
        })));
        expect(mocks.exito).toHaveBeenCalledWith("Datos corregidos. La empresa recibió un aviso.");
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("DEC-092 en los estados en que la empresa lo corrige sola, no hay botón y dice por qué", () => {
        render(<CorreccionDatosEmpresaAdmin empresaId={19} datos={datos} vistaAt={VISTA} puedeCorregir={false}
            motivoNoCorregible="Mientras no envía su solicitud, la empresa corrige estos datos ella misma." />);

        expect(screen.queryByRole("button", { name: /Corregir/ })).not.toBeInTheDocument();
        expect(screen.getByText(/la empresa corrige estos datos ella misma/)).toBeInTheDocument();
    });
});
