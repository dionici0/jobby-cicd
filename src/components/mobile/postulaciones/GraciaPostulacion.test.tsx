// @vitest-environment jsdom
// RN-POS-04 (DEC-095): en la app, la cuenta regresiva de los 5 minutos con «Cancelar» y, si la canceló a tiempo, «Reactivar».
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    cancelar: vi.fn(),
    reactivar: vi.fn(),
    refresh: vi.fn(),
}));

vi.mock("@/actions/postulaciones", () => ({ cancelarPostulacionAction: mocks.cancelar, reactivarPostulacionAction: mocks.reactivar }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { GraciaPostulacion } from "./GraciaPostulacion";

const AHORA = new Date("2026-12-01T15:00:00.000Z");
const enSegundos = (s: number) => new Date(AHORA.getTime() + s * 1000).toISOString();

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(AHORA);
    mocks.cancelar.mockResolvedValue({ success: true, message: "Postulación cancelada." });
    mocks.reactivar.mockResolvedValue({ success: true, message: "Postulación reactivada." });
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
});

describe("GraciaPostulacion (RN-POS-04)", () => {
    it("RN-POS-04 dentro de los 5 minutos cuenta hacia atrás y deja cancelar, con confirmación", async () => {
        render(<GraciaPostulacion postulacionId={33} estatus="ENVIADA" editableHasta={enSegundos(125)} canceladaConLaCuenta={false} />);
        expect(screen.getByText("02:05")).toBeTruthy();
        act(() => { vi.advanceTimersByTime(5000); });
        expect(screen.getByText("02:00")).toBeTruthy();

        fireEvent.click(screen.getByRole("button", { name: /Cancelar postulación/ }));
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" })); });
        expect(mocks.cancelar).toHaveBeenCalledWith(33);
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("RN-POS-04 cuando se acaban los 5 minutos ya no aparece", () => {
        const { container } = render(<GraciaPostulacion postulacionId={33} estatus="ENVIADA" editableHasta={enSegundos(2)} canceladaConLaCuenta={false} />);
        expect(container.textContent).toContain("00:02");
        act(() => { vi.advanceTimersByTime(3000); });
        expect(container.textContent).toBe("");
    });

    it("RN-POS-04 una cancelada a tiempo se puede reactivar; con la gracia vencida, la empresa decidiendo o cancelada con la cuenta, no", async () => {
        const { unmount } = render(<GraciaPostulacion postulacionId={33} estatus="CANCELADA" editableHasta={enSegundos(60)} canceladaConLaCuenta={false} />);
        await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Reactivar postulación/ })); });
        expect(mocks.reactivar).toHaveBeenCalledWith(33);
        unmount();

        for (const props of [
            { estatus: "CANCELADA", editableHasta: enSegundos(-1), canceladaConLaCuenta: false },
            { estatus: "EN_REVISION", editableHasta: enSegundos(60), canceladaConLaCuenta: false },
            // RN-POS-03: lo cancelado con la baja o la desactivación de la cuenta no se reactiva
            { estatus: "CANCELADA", editableHasta: enSegundos(60), canceladaConLaCuenta: true },
        ]) {
            const vista = render(<GraciaPostulacion postulacionId={33} {...props} />);
            expect(vista.container.textContent).toBe("");
            vista.unmount();
        }
    });
});
