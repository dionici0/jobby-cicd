import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const mocks = vi.hoisted(() => ({
    sesion: vi.fn(), leer: vi.fn(),
    redirect: vi.fn((ruta: string) => { throw new Error(`NEXT_REDIRECT:${ruta}`); }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("@/lib/notificaciones/listaNotificaciones", () => ({ leerNotificaciones: mocks.leer }));

import NotificacionesAdminPage from "./page";
import PaginaNotificaciones from "@/components/notificaciones/PaginaNotificaciones";

beforeEach(() => {
    vi.clearAllMocks();
    mocks.leer.mockResolvedValue({ total: 0, noLeidas: 0, siguienteCursor: null, notificaciones: [] });
});

describe("«Ver todas las notificaciones» del admin (RN-NOT-08, KAN-43)", () => {
    it("RN-NOT-08 lista los avisos del admin de la sesión", async () => {
        mocks.sesion.mockResolvedValue({ userId: 1 });
        const pagina = await NotificacionesAdminPage({ searchParams: Promise.resolve({}) }) as ReactElement<{ children: ReactElement }>;
        expect(mocks.leer).toHaveBeenCalledWith(1, { cursor: undefined });
        expect(pagina.props.children.type).toBe(PaginaNotificaciones);
    });

    it("sin sesión va al acceso de administradores", async () => {
        mocks.sesion.mockResolvedValue(null);
        await expect(NotificacionesAdminPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_REDIRECT:/admin/login");
    });
});
