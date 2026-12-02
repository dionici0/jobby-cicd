import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(), leer: vi.fn(), contar: vi.fn(),
    redirect: vi.fn((ruta: string) => { throw new Error(`NEXT_REDIRECT:${ruta}`); }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/notificaciones/listaNotificaciones", () => ({ leerNotificaciones: mocks.leer }));
vi.mock("@/lib/notificaciones/postulacionesNuevas", () => ({ contarPostulacionesSinAbrir: mocks.contar }));

import NotificacionesEmpresaPage from "./page";

const lista = { total: 1, noLeidas: 1, siguienteCursor: null, notificaciones: [] };
const nuevas = { total: 2, totalVacantes: 1, vacantes: [] };

beforeEach(() => {
    vi.clearAllMocks();
    mocks.leer.mockResolvedValue(lista);
    mocks.contar.mockResolvedValue(nuevas);
});

describe("«Ver todas las notificaciones» de la empresa (RN-NOT-08, KAN-43)", () => {
    it("RN-NOT-08 lista sus avisos y sus postulaciones sin abrir", async () => {
        mocks.usuario.mockResolvedValue({ id: 41, empresa: { id: 19, estatus_verificacion: "APROBADA", primeraAprobacionAt: new Date() } });
        const pagina = await NotificacionesEmpresaPage({ searchParams: Promise.resolve({ cursor: "30" }) }) as ReactElement<{ lista: unknown; postulaciones: unknown }>;
        expect(mocks.leer).toHaveBeenCalledWith(41, { cursor: "30" });
        // Aquí, todas sus vacantes (la campana muestra solo las primeras)
        expect(mocks.contar).toHaveBeenCalledWith(19, expect.any(Date), null);
        expect(pagina.props).toEqual({ lista, postulaciones: nuevas });
    });

    it("RN-NOT-02 a la empresa en revisión tras sus correcciones no le cuenta postulaciones: abrirlas no las marca «Vista»", async () => {
        mocks.usuario.mockResolvedValue({ id: 41, empresa: { id: 19, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: new Date() } });
        const pagina = await NotificacionesEmpresaPage({ searchParams: Promise.resolve({}) }) as ReactElement<{ postulaciones: unknown }>;
        expect(mocks.contar).not.toHaveBeenCalled();
        expect(pagina.props.postulaciones).toBeNull();
    });

    it("RN-EMP-07 a la empresa suspendida no le muestra sus candidatos", async () => {
        mocks.usuario.mockResolvedValue({ id: 41, empresa: { id: 19, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: new Date() } });
        const pagina = await NotificacionesEmpresaPage({ searchParams: Promise.resolve({}) }) as ReactElement<{ postulaciones: unknown }>;
        expect(mocks.contar).not.toHaveBeenCalled();
        expect(pagina.props.postulaciones).toBeNull();
    });

    it("sin cuenta de empresa va al acceso de empresas", async () => {
        mocks.usuario.mockResolvedValue(null);
        await expect(NotificacionesEmpresaPage({ searchParams: Promise.resolve({}) })).rejects.toThrow("NEXT_REDIRECT:/login?tipo=empresa");
    });
});
