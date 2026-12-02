// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const mocks = vi.hoisted(() => ({
    suspender: vi.fn(), reactivar: vi.fn(), desactivar: vi.fn(), reactivarCuenta: vi.fn(), refresh: vi.fn(), exito: vi.fn(), error: vi.fn(),
}));
vi.mock("@/actions/adminEmpresas", () => ({ suspenderEmpresa: mocks.suspender, reactivarEmpresa: mocks.reactivar }));
vi.mock("@/actions/adminCuentas", () => ({ desactivarCuentaAction: mocks.desactivar, reactivarCuentaAdminAction: mocks.reactivarCuenta }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, error: mocks.error } }));

import SancionesEmpresaAdmin from "./SancionesEmpresaAdmin";

type Props = ComponentProps<typeof SancionesEmpresaAdmin>;
const base: Props = {
    empresaId: 19, usuarioId: 70, estatus: "APROBADA", estadoCuenta: "ACTIVA", cambioCuentaAt: null, motivoCuenta: null,
    puedeSuspender: true, levantarHacia: null,
};

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("Sanciones de la empresa (RN-ADM-03, RN-ADM-04, RN-ADM-05; PM 2026-11-29)", () => {
    it("RN-ADM-05 suspender y desactivar están juntos, cada uno con una línea que dice qué hace", () => {
        render(<SancionesEmpresaAdmin {...base} />);

        expect(screen.getByRole("region", { name: "Sanciones" })).toBeInTheDocument();
        expect(screen.getByText("Suspender · temporal")).toBeInTheDocument();
        expect(screen.getByText(/Si no levantas la suspensión en 30 días, se cierran/)).toBeInTheDocument();
        expect(screen.getByText("Desactivar cuenta · definitivo")).toBeInTheDocument();
        expect(screen.getByText(/Reactivarla no recupera lo que se cerró/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Suspender" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Desactivar cuenta" })).toBeInTheDocument();
    });

    it("HZ-54 RN-EMP-09 suspender dice que no verá candidatos y lo de los 30 días, y pide el motivo", async () => {
        mocks.suspender.mockResolvedValue({ success: true });
        render(<SancionesEmpresaAdmin {...base} />);

        fireEvent.click(screen.getByRole("button", { name: "Suspender" }));
        const dialogo = screen.getByRole("dialog", { name: "Suspender empresa" });
        expect(dialogo).toHaveTextContent(/no verá a sus candidatos/);
        expect(dialogo).toHaveTextContent(/Si no levantas la suspensión en 30 días, sus vacantes se cerrarán/);
        expect(dialogo).toHaveTextContent(/Al levantarla volverá a «Aprobada»/);
        const confirmar = screen.getByRole("button", { name: "Sí, suspender" });
        expect(confirmar).toBeDisabled();

        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Quejas por cambios de horario" } });
        fireEvent.click(confirmar);
        await waitFor(() => expect(mocks.suspender).toHaveBeenCalledWith(19, "Quejas por cambios de horario"));
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it.each([
        { levantarHacia: "APROBADA" as const, texto: /vuelve a «Aprobada» sin pedir otra constancia fiscal/ },
        { levantarHacia: "REQUIERE_CAMBIOS" as const, texto: /vuelve a «Requiere cambios» para terminar sus correcciones/ },
    ])("RN-EMP-10 «Levantar suspensión» dice a qué estado vuelve ($levantarHacia) (DEC-063)", async ({ levantarHacia, texto }) => {
        mocks.reactivar.mockResolvedValue({ success: true });
        render(<SancionesEmpresaAdmin {...base} estatus="SUSPENDIDA" puedeSuspender={false} levantarHacia={levantarHacia} />);

        expect(screen.queryByRole("button", { name: "Suspender" })).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Levantar suspensión" }));
        expect(screen.getByRole("dialog", { name: "Levantar la suspensión" })).toHaveTextContent(texto);
        fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "Se aclaró la queja" } });
        fireEvent.click(screen.getByRole("button", { name: "Sí, levantar la suspensión" }));

        await waitFor(() => expect(mocks.reactivar).toHaveBeenCalledWith(19, "Se aclaró la queja"));
    });

    it("RN-ADM-03 donde no se puede suspender lo dice, sin botón", () => {
        render(<SancionesEmpresaAdmin {...base} estatus="PENDIENTE" puedeSuspender={false} />);

        expect(screen.queryByRole("button", { name: "Suspender" })).not.toBeInTheDocument();
        expect(screen.getByText(/Solo se suspende una empresa aprobada/)).toBeInTheDocument();
    });

    it("DEC-091 con la cuenta desactivada y suspendida no se levanta la suspensión: primero se reactiva la cuenta", () => {
        render(<SancionesEmpresaAdmin {...base} estatus="SUSPENDIDA" estadoCuenta="DESACTIVADA" puedeSuspender={false} levantarHacia="APROBADA" />);

        expect(screen.queryByRole("button", { name: "Levantar suspensión" })).not.toBeInTheDocument();
        expect(screen.getByText(/primero reactiva la cuenta/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Reactivar cuenta" })).toBeInTheDocument();
    });

    it("con la cuenta sin verificar no hay botones de cuenta, pero lo explica", () => {
        render(<SancionesEmpresaAdmin {...base} estatus="SIN_ENVIAR" estadoCuenta="PENDIENTE" puedeSuspender={false} />);

        expect(screen.queryByRole("button", { name: /cuenta/ })).not.toBeInTheDocument();
        expect(screen.getByText(/Todavía no verifica su correo/)).toBeInTheDocument();
    });

    it("RN-ADM-05 con la cuenta desactivada: se reactiva aquí, dice el motivo y no se suspende", async () => {
        mocks.reactivarCuenta.mockResolvedValue({ success: true });
        render(<SancionesEmpresaAdmin {...base} estadoCuenta="DESACTIVADA" motivoCuenta="Cerró el negocio" />);

        expect(screen.getByText("Desactivada")).toBeInTheDocument();
        expect(screen.getByText("Cerró el negocio")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Suspender" })).not.toBeInTheDocument();
        expect(screen.getByText(/Con la cuenta desactivada no se suspende ni se levanta la suspensión/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Desactivar cuenta" })).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Reactivar cuenta" }));
        fireEvent.click(screen.getByRole("button", { name: "Sí, reactivar" }));
        await waitFor(() => expect(mocks.reactivarCuenta).toHaveBeenCalledWith(70, ""));
    });

    it("RN-CTA-11 desactivar dice qué va a pasar y exige el motivo", async () => {
        mocks.desactivar.mockResolvedValue({ success: true });
        render(<SancionesEmpresaAdmin {...base} />);

        fireEvent.click(screen.getByRole("button", { name: "Desactivar cuenta" }));
        const dialogo = screen.getByRole("dialog", { name: "Desactivar cuenta" });
        expect(dialogo).toHaveTextContent(/Sus vacantes se cierran y sus candidatos en proceso reciben/);
        expect(screen.getByRole("button", { name: "Sí, desactivar" })).toBeDisabled();
        fireEvent.change(screen.getByLabelText(/Motivo \(obligatorio/), { target: { value: "Pidió darse de baja" } });
        fireEvent.click(screen.getByRole("button", { name: "Sí, desactivar" }));
        await waitFor(() => expect(mocks.desactivar).toHaveBeenCalledWith(70, "Pidió darse de baja"));
    });
});
