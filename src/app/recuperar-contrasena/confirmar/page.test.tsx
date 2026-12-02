// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ restablecer: vi.fn(), push: vi.fn() }));
vi.mock("@/actions/recovery", () => ({ resetPasswordAction: mocks.restablecer }));
vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: mocks.push }),
    useSearchParams: () => new URLSearchParams("token=abc"),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn(), dismiss: vi.fn() }) }));

import ConfirmarRecuperarPage from "./page";

async function crearContrasena() {
    render(<ConfirmarRecuperarPage />);
    const clave = "Clave-de-prueba-1";
    fireEvent.change(await screen.findByLabelText(/^Nueva Contraseña/), { target: { value: clave } });
    fireEvent.change(screen.getByLabelText(/^Confirmar Nueva Contraseña/), { target: { value: clave } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Actualizar contraseña/ })); });
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => vi.useRealTimers());

describe("crear o restablecer la contraseña con el enlace", () => {
    it("RN-ADM-02 un admin nuevo, al crear su contraseña, va al acceso de administradores (KAN-47)", async () => {
        mocks.restablecer.mockResolvedValue({ success: true, rol: "ADMIN" });
        await crearContrasena();
        expect(mocks.restablecer).toHaveBeenCalledWith("abc", "Clave-de-prueba-1");
        expect(screen.getByRole("link", { name: /Volver al inicio de sesión/ })).toHaveAttribute("href", "/admin/login");
        await act(async () => { vi.advanceTimersByTime(3000); });
        expect(mocks.push).toHaveBeenCalledWith("/admin/login");
    });

    it("RN-CTA-14 un estudiante o una empresa siguen yendo a su acceso", async () => {
        mocks.restablecer.mockResolvedValue({ success: true, rol: "ESTUDIANTE" });
        await crearContrasena();
        await act(async () => { vi.advanceTimersByTime(3000); });
        expect(mocks.push).toHaveBeenCalledWith("/login");
    });
});
