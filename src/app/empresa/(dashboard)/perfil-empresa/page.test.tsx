// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { EstatusEmpresa, type Empresa } from "@prisma/client";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((ruta: string): never => { throw new Error(ruta); }) }));
vi.mock("@/actions/perfilEmpresa", () => ({
    actualizarLogoEmpresa: vi.fn(), eliminarLogoEmpresa: vi.fn(),
    actualizarBannerEmpresa: vi.fn(), eliminarBannerEmpresa: vi.fn(),
}));

import PerfilEmpresaPage from "./page";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";

const empresa: Empresa = {
    id: 1, usuarioId: 7, nombre_comercial: "Empresa de prueba",
    descripcion: null, logo_url: "data:image/png;base64,bG9nbw==", banner_url: "data:image/png;base64,YmFubmVy",
    sitio_web: null, enlaces: null, razon_social: null, rfc: null,
    estado: "Quintana Roo", municipio: "Chetumal",
    nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
    cargo_contacto: "Reclutadora", telefono_contacto: null,
    contactoAutorizado: true, contactoAutorizadoAt: new Date("2026-09-01"),
    fotos_empresa: [], estatus_verificacion: "SIN_ENVIAR", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
    createdAt: new Date("2026-09-01"), updatedAt: new Date("2026-09-01"),
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("PerfilEmpresaPage", () => {
    function usuarioCon(estatus: EstatusEmpresa) {
        return {
            id: 7, correo: "empresa@example.test", rol: "EMPRESA" as const, estadoCuenta: "ACTIVA" as const,
            deletedAt: null, verifiedAt: new Date("2026-09-01"),
            empresa: { ...empresa, estatus_verificacion: estatus },
            estudiante: null, admin: null,
        };
    }

    // RN-EMP-11: la aprobada edita su perfil público (4 enlaces: botón, descripción, fotos y sitio web), pero no
    // sus datos legales; rechazada y suspendida no editan nada
    it.each([
        [EstatusEmpresa.SIN_ENVIAR, 5],
        // RN-EMP-13 (DEC-016): en revisión no edita nada
        [EstatusEmpresa.PENDIENTE, 0],
        [EstatusEmpresa.REQUIERE_CAMBIOS, 5],
        [EstatusEmpresa.APROBADA, 4],
        [EstatusEmpresa.RECHAZADA, 0],
        [EstatusEmpresa.SUSPENDIDA, 0],
    ])("alinea todos los enlaces de edicion y medios para %s", async (estatus, enlaces) => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioCon(estatus));

        const { container } = render(await PerfilEmpresaPage());
        const enlacesEdicion = screen.getAllByRole("link").filter(
            enlace => enlace.getAttribute("href")?.startsWith("/empresa/perfil-empresa/editar/"),
        );

        expect(enlacesEdicion).toHaveLength(enlaces);
        expect(container.querySelectorAll('input[type="file"]')).toHaveLength(enlaces > 0 ? 2 : 0);
        expect(screen.getByRole("link", { name: "Volver a inicio" })).toBeInTheDocument();
        if (enlaces === 0) {
            expect(screen.getByText(estatus === "PENDIENTE"
                ? /Tu solicitud está en revisión: no puedes editar tu perfil hasta que la escuela responda/
                : /Tu perfil no se puede editar en el estado actual de tu empresa/)).toBeInTheDocument();
        }
        expect(screen.queryByText(/Perfil en modo de solo lectura/)).not.toBeInTheDocument();
        expect(getUsuarioAutenticado).toHaveBeenCalledWith({
            rolesPermitidos: ["EMPRESA"], incluirDetalles: false, exigirVerificado: false,
        });
    });

    it("RN-EMP-11 la aprobada ve «Editar perfil» hacia el Paso 3 y puede cambiar el logo, pero no quitarlo", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioCon(EstatusEmpresa.APROBADA));
        render(await PerfilEmpresaPage());

        expect(screen.getByRole("link", { name: /Editar perfil/ })).toHaveAttribute("href", "/empresa/perfil-empresa/editar/paso-3");
        expect(screen.getByText(/los cambios en tu perfil público no vuelven a revisión/)).toBeInTheDocument();
        expect(screen.getByLabelText("Cambiar logo")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Eliminar logo" })).not.toBeInTheDocument();
    });

    it("antes de aprobarse, la empresa sí puede quitar el logo", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioCon(EstatusEmpresa.SIN_ENVIAR));
        render(await PerfilEmpresaPage());
        expect(screen.getByRole("button", { name: "Eliminar logo" })).toBeInTheDocument();
    });

    it("rechaza un usuario no autorizado sin depender del layout", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(null);
        await expect(PerfilEmpresaPage()).rejects.toThrow("/login?tipo=empresa");
    });

    it("dirige a OTP antes de mostrar datos de un correo no verificado", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: 7, correo: "empresa+otp@example.test", rol: "EMPRESA", estadoCuenta: "PENDIENTE" as const,
            deletedAt: null, verifiedAt: null, empresa, estudiante: null, admin: null,
        });
        await expect(PerfilEmpresaPage()).rejects.toThrow(/^\/verificar-correo$/);
    });
});
