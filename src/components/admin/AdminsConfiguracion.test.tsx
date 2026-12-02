// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ crear: vi.fn(), desactivar: vi.fn(), reactivar: vi.fn(), reenviar: vi.fn(), refrescar: vi.fn() }));
vi.mock("@/actions/adminPersonal", () => ({
    crearAdminAction: mocks.crear, desactivarAdminAction: mocks.desactivar,
    reactivarAdminAction: mocks.reactivar, reenviarEnlaceAdminAction: mocks.reenviar,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refrescar }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import AdminsConfiguracion from "./AdminsConfiguracion";
import type { AdminDeLaLista } from "@/lib/admins/personal";

const admin = (id: number, cambios: Partial<AdminDeLaLista> = {}): AdminDeLaLista => ({
    id, nombre: `Admin ${id}`, correo: `admin${id}@utchetumal.edu.mx`, esSuperAdmin: false, estado: "ACTIVO",
    cambioAt: null, motivo: null, esUnoMismo: false, ...cambios,
});

function fila(nombre: string) {
    return screen.getByText(nombre).closest("li") as HTMLElement;
}

beforeEach(() => {
    vi.clearAllMocks();
    for (const accion of [mocks.crear, mocks.desactivar, mocks.reactivar, mocks.reenviar]) accion.mockResolvedValue({ success: true, mensaje: "Listo" });
});

describe("«Personal y Config» (RN-ADM-02)", () => {
    it("RN-ADM-02 cada admin muestra solo lo que se puede hacer con él", () => {
        render(<AdminsConfiguracion admins={[
            admin(1, { esSuperAdmin: true, esUnoMismo: true }),
            admin(2, { estado: "SIN_CONTRASENA" }),
            admin(3, { estado: "DESACTIVADO", motivo: "Dejó Vinculación", cambioAt: "2026-11-20T15:00:00.000Z" }),
        ]} />);

        // Uno mismo no se desactiva
        expect(within(fila("Admin 1")).queryByRole("button", { name: /Desactivar/ })).not.toBeInTheDocument();
        expect(within(fila("Admin 1")).getByText("SuperAdmin")).toBeInTheDocument();
        expect(within(fila("Admin 2")).getByText("Sin crear su contraseña")).toBeInTheDocument();
        expect(within(fila("Admin 2")).getByRole("button", { name: /Reenviar enlace/ })).toBeInTheDocument();
        expect(within(fila("Admin 2")).getByRole("button", { name: /Desactivar/ })).toBeInTheDocument();
        expect(within(fila("Admin 3")).getByText("Motivo: Dejó Vinculación")).toBeInTheDocument();
        expect(within(fila("Admin 3")).getByRole("button", { name: /Reactivar/ })).toBeInTheDocument();
        expect(within(fila("Admin 3")).queryByRole("button", { name: /Desactivar/ })).not.toBeInTheDocument();
    });

    it("RN-ADM-02 desactivar pide un motivo y lo manda", async () => {
        render(<AdminsConfiguracion admins={[admin(2)]} />);
        fireEvent.click(screen.getByRole("button", { name: /Desactivar/ }));
        const dialogo = await screen.findByRole("dialog");
        const confirmar = within(dialogo).getByRole("button", { name: "Desactivar" });
        expect(confirmar).toBeDisabled();
        fireEvent.change(within(dialogo).getByLabelText("Motivo"), { target: { value: "Dejó Vinculación" } });
        fireEvent.click(confirmar);
        await waitFor(() => expect(mocks.desactivar).toHaveBeenCalledWith(2, "Dejó Vinculación"));
        expect(mocks.refrescar).toHaveBeenCalled();
    });

    it("RN-ADM-02 agregar un admin manda correo, nombre, apellidos y si es superadmin", async () => {
        render(<AdminsConfiguracion admins={[admin(1, { esUnoMismo: true })]} />);
        fireEvent.click(screen.getByRole("button", { name: /Agregar admin/ }));
        const dialogo = await screen.findByRole("dialog");
        fireEvent.change(within(dialogo).getByLabelText("Correo institucional"), { target: { value: "rosa@utchetumal.edu.mx" } });
        fireEvent.change(within(dialogo).getByLabelText("Nombre"), { target: { value: "Rosa" } });
        fireEvent.change(within(dialogo).getByLabelText("Apellido paterno"), { target: { value: "Díaz" } });
        fireEvent.click(within(dialogo).getByRole("checkbox"));
        fireEvent.click(within(dialogo).getByRole("button", { name: /Agregar y enviar enlace/ }));
        await waitFor(() => expect(mocks.crear).toHaveBeenCalledWith({
            correo: "rosa@utchetumal.edu.mx", nombre: "Rosa", apellidoPaterno: "Díaz", apellidoMaterno: "", esSuperAdmin: true,
        }));
    });

    it("si el servidor rechaza el alta, lo escrito se conserva para corregirlo", async () => {
        mocks.crear.mockResolvedValue({ error: "Usa un correo institucional (@utchetumal.edu.mx)." });
        render(<AdminsConfiguracion admins={[admin(1, { esUnoMismo: true })]} />);
        fireEvent.click(screen.getByRole("button", { name: /Agregar admin/ }));
        const dialogo = await screen.findByRole("dialog");
        fireEvent.change(within(dialogo).getByLabelText("Correo institucional"), { target: { value: "rosa@gmail.com" } });
        fireEvent.change(within(dialogo).getByLabelText("Nombre"), { target: { value: "Rosa" } });
        fireEvent.change(within(dialogo).getByLabelText("Apellido paterno"), { target: { value: "Díaz" } });
        fireEvent.click(within(dialogo).getByRole("button", { name: /Agregar y enviar enlace/ }));
        await waitFor(() => expect(mocks.crear).toHaveBeenCalled());
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        expect(within(screen.getByRole("dialog")).getByLabelText("Nombre")).toHaveValue("Rosa");
    });

    it("RN-ADM-02 reenvía el enlace a quien no ha creado su contraseña", async () => {
        render(<AdminsConfiguracion admins={[admin(2, { estado: "SIN_CONTRASENA" })]} />);
        fireEvent.click(screen.getByRole("button", { name: /Reenviar enlace/ }));
        await waitFor(() => expect(mocks.reenviar).toHaveBeenCalledWith(2));
    });
});
