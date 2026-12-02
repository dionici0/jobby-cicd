import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";

const mocks = vi.hoisted(() => ({
    sesion: vi.fn(), estudiante: vi.fn(), usuario: vi.fn(), perfilComunidad: vi.fn(),
    redirect: vi.fn((ruta: string) => { throw new Error(`NEXT_REDIRECT:${ruta}`); }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("@/lib/syncPerfilEstudiante", () => ({ obtenerEstudianteYSincronizarHito: mocks.estudiante }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/actions/chat/mensajes", () => ({ obtenerConversacionesBandejaAction: async () => [] }));
vi.mock("@/actions/chat/solicitudes", () => ({ obtenerSolicitudesContactoAction: async () => ({ recibidas: [], enviadas: [] }) }));
vi.mock("@/actions/comunidad/helpers", () => ({ obtenerOCrearPerfilComunidad: mocks.perfilComunidad }));
vi.mock("@/lib/perfilEstudiante", () => ({ calcularProgresoEstudiante: () => ({ progreso: 50, faltantes: [], faltantesAlerta: [] }) }));
vi.mock("@/components/DashboardShell", () => ({ default: () => null }));
vi.mock("@/components/providers/ThemeProvider", () => ({ ThemeProvider: () => null }));
vi.mock("@/components/notificaciones/NotificacionesListener", () => ({ default: () => null }));

import type { ReactElement } from "react";
import DashboardLayout from "./layout";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

beforeEach(() => {
    vi.clearAllMocks();
    mocks.sesion.mockResolvedValue({ userId: 7 });
    mocks.estudiante.mockResolvedValue(null);
});

describe("panel del estudiante con otra cuenta (HZ-72, KAN-43)", () => {
    it.each([["EMPRESA", "/empresa/inicio"], ["ADMIN", "/admin"]])(
        "HZ-72 una cuenta %s que abre /notificaciones va a su panel, no a «Error cargando perfil»",
        async (rol, destino) => {
            mocks.usuario.mockResolvedValue({ id: 7, rol });
            await expect(DashboardLayout({ children: null })).rejects.toThrow(`NEXT_REDIRECT:${destino}`);
        },
    );
});

describe("panel del estudiante con el chat y la comunidad apagados (RN-GEN-01, HZ-22)", () => {
    const estudiante = {
        id: 70, nombre: "Ana", apellidoPaterno: "Pérez", carrera: { nombre: "Software" }, universidad: { siglas: "UTCH" },
        municipio: null, estado: null, perfil_completado_at: null, idiomas: [], foto_perfil_url: null, tipos_contrato: [],
    };

    /** Las props con que el layout monta el shell (ThemeProvider > DashboardShell). */
    async function propsDelShell() {
        const arbol = await DashboardLayout({ children: null }) as ReactElement<{ children: ReactElement<Record<string, unknown>> }>;
        return arbol.props.children.props;
    }

    beforeEach(() => {
        mocks.estudiante.mockResolvedValue({ estudiante });
        mocks.usuario.mockResolvedValue({ id: 7, rol: "ESTUDIANTE", correo: "ana@utchetumal.edu.mx", estudiante: null, empresa: null });
        mocks.perfilComunidad.mockResolvedValue({ perfil: { id: 900 } });
    });

    it("RN-GEN-01 apagados: no crea el perfil de comunidad ni prepara el chat, y oculta sus menús", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        const props = await propsDelShell();
        expect(props.funciones).toEqual({ chat: false, comunidad: false });
        expect(props.chatInicial).toBeUndefined();
        expect(mocks.perfilComunidad).not.toHaveBeenCalled();
        vi.unstubAllEnvs();
    });

    it("RN-GEN-01 encendidos: todo sigue como antes", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "true");
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "true");
        const props = await propsDelShell();
        expect(props.funciones).toEqual({ chat: true, comunidad: true });
        expect(props.chatInicial).toMatchObject({ perfilComunidad: { id: 900 }, conversaciones: [] });
        vi.unstubAllEnvs();
    });
});
