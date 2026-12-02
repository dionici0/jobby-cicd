// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ correo: vi.fn(), nombre: vi.fn(), refresh: vi.fn(), exito: vi.fn(), error: vi.fn() }));

vi.mock("@/actions/adminCuentaEmpresa", () => ({ cambiarCorreoEmpresaAction: mocks.correo, cambiarNombreComercialAction: mocks.nombre }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, error: mocks.error } }));

import CuentaEmpresaAdmin from "./CuentaEmpresaAdmin";

const props = {
    empresaId: 19, correo: "anterior@empresa.test", nombreComercial: "Empresa Uno",
    contacto: { nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "", cargo: "Reclutadora" },
    cuentaActiva: true, puedeCambiarCorreo: true, puedeCambiarNombre: true,
};

describe("CuentaEmpresaAdmin (RN-EMP-16, DEC-045)", () => {
    beforeEach(() => vi.resetAllMocks());

    it("RN-EMP-16 el cambio de correo explica sus efectos y exige motivo y confirmación", async () => {
        mocks.correo.mockResolvedValue({ success: true, message: "Correo cambiado a rh@empresa.test. Le enviamos un enlace para crear su contraseña." });
        render(<CuentaEmpresaAdmin {...props} />);
        fireEvent.click(screen.getByRole("button", { name: /Cambiar correo/ }));
        expect(screen.getByText(/la contraseña actual deja de servir y al correo nuevo le llega un enlace para crear su contraseña/)).toBeInTheDocument();
        expect(screen.getByLabelText("Nombre(s)")).toHaveValue("Ana");

        const confirmar = screen.getAllByRole("button", { name: "Cambiar correo" }).at(-1)!;
        fireEvent.change(screen.getByLabelText("Correo nuevo"), { target: { value: "rh@empresa.test" } });
        fireEvent.change(screen.getByLabelText("Motivo (obligatorio)"), { target: { value: "El reclutador dejó la empresa" } });
        expect(confirmar).toBeDisabled();
        fireEvent.click(screen.getByRole("checkbox"));
        fireEvent.click(confirmar);

        await waitFor(() => expect(mocks.correo).toHaveBeenCalledWith(19, {
            correoNuevo: "rh@empresa.test", nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "", cargo: "Reclutadora",
            motivo: "El reclutador dejó la empresa", confirmado: true,
        }));
        expect(mocks.exito).toHaveBeenCalled();
        expect(mocks.refresh).toHaveBeenCalled();

        // Al reabrirlo empieza vacío: la confirmación con la empresa se marca de nuevo
        await waitFor(() => expect(screen.queryByLabelText("Correo nuevo")).not.toBeInTheDocument());
        fireEvent.click(screen.getByRole("button", { name: /Cambiar correo/ }));
        expect(screen.getByLabelText("Correo nuevo")).toHaveValue("");
        expect(screen.getByLabelText("Motivo (obligatorio)")).toHaveValue("");
        expect(screen.getByRole("checkbox")).not.toBeChecked();
    });

    it("RN-EMP-16 el nombre comercial pide un nombre distinto y un motivo", async () => {
        mocks.nombre.mockResolvedValue({ error: "La empresa cambió. Recarga la página e intenta de nuevo." });
        render(<CuentaEmpresaAdmin {...props} />);
        fireEvent.click(screen.getByRole("button", { name: /Cambiar nombre comercial/ }));
        const confirmar = screen.getByRole("button", { name: "Cambiar nombre" });
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Cambió de marca" } });
        expect(confirmar).toBeDisabled();
        fireEvent.change(screen.getByLabelText("Nombre comercial"), { target: { value: "Empresa Dos" } });
        fireEvent.click(confirmar);
        await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("La empresa cambió. Recarga la página e intenta de nuevo."));
        expect(mocks.nombre).toHaveBeenCalledWith(19, { nombreComercial: "Empresa Dos", motivo: "Cambió de marca" });
    });

    it("RN-EMP-16 al reabrir tras un cambio, el diálogo trae el nombre comercial de hoy, no el anterior", async () => {
        mocks.nombre.mockResolvedValue({ success: true, message: "Nombre comercial cambiado." });
        const { rerender } = render(<CuentaEmpresaAdmin {...props} />);
        fireEvent.click(screen.getByRole("button", { name: /Cambiar nombre comercial/ }));
        fireEvent.change(screen.getByLabelText("Nombre comercial"), { target: { value: "Empresa Dos" } });
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Cambió de marca" } });
        fireEvent.click(screen.getByRole("button", { name: "Cambiar nombre" }));
        await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());

        // La página se refresca con el nombre nuevo
        rerender(<CuentaEmpresaAdmin {...props} nombreComercial="Empresa Dos" />);
        await waitFor(() => expect(screen.queryByLabelText("Nombre comercial")).not.toBeInTheDocument());
        fireEvent.click(screen.getByRole("button", { name: /Cambiar nombre comercial/ }));
        expect(screen.getByLabelText("Nombre comercial")).toHaveValue("Empresa Dos");
        expect(screen.getByLabelText(/Motivo/)).toHaveValue("");
    });

    it("RN-EMP-16 sin permisos no hay botones; con la cuenta desactivada no se cambia el correo", () => {
        const { rerender } = render(<CuentaEmpresaAdmin {...props} puedeCambiarCorreo={false} puedeCambiarNombre={false} />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.getByText("anterior@empresa.test")).toBeInTheDocument();
        rerender(<CuentaEmpresaAdmin {...props} cuentaActiva={false} />);
        expect(screen.getByRole("button", { name: /Cambiar correo/ })).toBeDisabled();
    });
});
