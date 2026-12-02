// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { EstatusEmpresa, type Empresa } from "@prisma/client";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { empresa: { findUnique: vi.fn() }, postulacion: { count: vi.fn() } } }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((ruta: string): never => { throw new Error(ruta); }) }));
vi.mock("./AlertsInterceptor", () => ({ default: () => null }));
vi.mock("./BienvenidaAprobado", () => ({ default: () => null }));
vi.mock("./TimelineComunicaciones", () => ({ default: () => null }));

import EmpresaInicioPage from "./page";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";

const empresa: Empresa = {
    id: 1, usuarioId: 7, nombre_comercial: "Empresa de prueba",
    descripcion: null, logo_url: null, banner_url: null,
    sitio_web: null, enlaces: null, razon_social: "Empresa de prueba", rfc: "EPT010101AAA",
    estado: "Quintana Roo", municipio: "Chetumal",
    nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
    cargo_contacto: "Reclutadora", telefono_contacto: null,
    contactoAutorizado: true, contactoAutorizadoAt: new Date("2026-09-01"),
    fotos_empresa: [], estatus_verificacion: "SIN_ENVIAR", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
    createdAt: new Date("2026-09-01"), updatedAt: new Date("2026-09-01"),
};

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({
        id: 7, correo: "empresa@example.test", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const,
        deletedAt: null, verifiedAt: new Date("2026-09-01"), empresa, estudiante: null, admin: null,
    });
});

describe("EmpresaInicioPage", () => {
    it.each([
        [EstatusEmpresa.SIN_ENVIAR, true],
        // RN-EMP-13 (DEC-016): en revisión no hay enlaces de edición
        [EstatusEmpresa.PENDIENTE, false],
        [EstatusEmpresa.REQUIERE_CAMBIOS, true],
        // RN-EMP-11: a la aprobada a la que le falta algo se le ofrece «Editar perfil», sin volver a revisión
        [EstatusEmpresa.APROBADA, true],
        [EstatusEmpresa.RECHAZADA, false],
        [EstatusEmpresa.SUSPENDIDA, false],
    ])("ofrece enlaces de edicion solo cuando corresponde para %s", async (estatus, editable) => {
        const datos = { ...empresa, estatus_verificacion: estatus, vacantes: [], comunicaciones: [], constanciaFiscal: null };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);

        render(await EmpresaInicioPage());
        const enlacesEdicion = screen.getAllByRole("link").filter(
            enlace => enlace.getAttribute("href")?.startsWith("/empresa/perfil-empresa/editar/"),
        );

        expect(enlacesEdicion.length > 0).toBe(editable);
        expect(screen.getByRole("link", { name: /Ver Perfil/ })).toBeInTheDocument();
        if (estatus === "PENDIENTE") expect(screen.getByText(/Mientras la revisamos no puedes editar tu perfil/)).toBeInTheDocument();
        if (estatus === "APROBADA") {
            expect(screen.getByRole("link", { name: "Editar perfil" })).toHaveAttribute("href", "/empresa/perfil-empresa/editar/paso-3");
            expect(screen.getByText(/sin volver a revisión\. Para los datos legales, comunícate con Vinculación/)).toBeInTheDocument();
            expect(screen.queryByText(/solicita a la administraci/)).not.toBeInTheDocument();
        }
        expect(getUsuarioAutenticado).toHaveBeenCalledWith({
            rolesPermitidos: ["EMPRESA"], incluirDetalles: false, exigirVerificado: false,
        });
    });

    it("RN-ADM-10 en revisión, la empresa ve desde cuándo envió su solicitud, sin plazo prometido (DEC-051)", async () => {
        const datos = {
            ...empresa, estatus_verificacion: EstatusEmpresa.PENDIENTE, solicitudEnviadaAt: new Date("2026-11-20T16:00:00Z"),
            vacantes: [], comunicaciones: [], constanciaFiscal: null,
        };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        render(await EmpresaInicioPage());
        expect(screen.getByText(/^Enviada el 20 de noviembre de 2026/)).toBeInTheDocument();
        expect(screen.queryByText(/horas hábiles|días hábiles/)).not.toBeInTheDocument();
    });

    it("conserva el conteo de vacantes ABIERTA", async () => {
        const datos = {
            ...empresa, vacantes: [{ estatus: "ABIERTA" }, { estatus: "PAUSADA" }],
            comunicaciones: [], constanciaFiscal: null,
        };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        render(await EmpresaInicioPage());

        const tarjeta = screen.getByText("Vacantes publicadas").parentElement;
        if (!tarjeta) throw new Error("No se encontro la tarjeta de vacantes");
        expect(within(tarjeta).getByText("1")).toBeInTheDocument();
    });

    it("muestra el agregado real de postulaciones no canceladas", async () => {
        const datos = { ...empresa, vacantes: [], comunicaciones: [], constanciaFiscal: null };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        vi.mocked(prisma.postulacion.count).mockResolvedValue(5);
        render(await EmpresaInicioPage());

        const tarjeta = screen.getByText("Postulaciones recibidas").parentElement;
        if (!tarjeta) throw new Error("No se encontro la tarjeta de candidatos");
        expect(within(tarjeta).getByText("5")).toBeInTheDocument();
        expect(prisma.postulacion.count).toHaveBeenCalledWith({
            where: { vacante: { empresaId: 1 }, estatus: { not: "CANCELADA" } },
        });
    });

    it("rechaza al usuario no autorizado antes de consultar el perfil", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(null);
        await expect(EmpresaInicioPage()).rejects.toThrow("/login?tipo=empresa");
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });
});

describe("RN-EMP-05 la aprobada ve por qué se levantó su suspensión (DEC-022)", () => {
    function conMensaje(asunto: string, createdAt: Date) {
        return { ...empresa, estatus_verificacion: EstatusEmpresa.APROBADA, vacantes: [], constanciaFiscal: null,
            comunicaciones: [{ id: 3, asunto, mensaje: "Se aclaró el reporte con la empresa.", createdAt }] };
    }

    it("RN-EMP-05 muestra el motivo si el último mensaje es el de la suspensión levantada", async () => {
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(conMensaje("Se levantó la suspensión", new Date()));
        render(await EmpresaInicioPage());
        expect(screen.getByText("La escuela levantó la suspensión de tu cuenta")).toBeInTheDocument();
        expect(screen.getByText("Se aclaró el reporte con la empresa.")).toBeInTheDocument();
    });

    it("pasados 30 días ya no lo muestra", async () => {
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(conMensaje("Se levantó la suspensión", new Date(Date.now() - 31 * 86_400_000)));
        render(await EmpresaInicioPage());
        expect(screen.queryByText("La escuela levantó la suspensión de tu cuenta")).not.toBeInTheDocument();
    });

    it("HZ-54 RN-EMP-09 la suspendida ya no lee «Temporalmente»: ve qué implica y el día en que se cierran sus postulaciones", async () => {
        const suspendidaAt = new Date(Date.now() - 2 * 86_400_000);
        const datos = { ...empresa, estatus_verificacion: EstatusEmpresa.SUSPENDIDA,
            primeraAprobacionAt: new Date("2026-09-01"), suspendidaAt, vacantes: [], constanciaFiscal: null, comunicaciones: [] };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        render(await EmpresaInicioPage());
        expect(screen.getByText("Tu cuenta está suspendida")).toBeInTheDocument();
        expect(screen.queryByText(/Temporalmente/)).not.toBeInTheDocument();
        expect(screen.getByText(/no puedes ver a tus candidatos ni comentar/)).toBeInTheDocument();
        expect(screen.getByText(/^Si la suspensión sigue el .+, ese día se cerrarán tus vacantes/)).toBeInTheDocument();
    });

    it("RN-EMP-19 la rechazada no puede reenviar su solicitud y su panel enlaza al Centro de ayuda (DEC-023)", async () => {
        const datos = { ...empresa, estatus_verificacion: EstatusEmpresa.RECHAZADA,
            motivo_rechazo: "El RFC no corresponde", vacantes: [], constanciaFiscal: null, comunicaciones: [] };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        render(await EmpresaInicioPage());
        expect(screen.getByText(/no puedes volver a enviarla/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Ir al Centro de ayuda" })).toHaveAttribute("href", "/centro-de-ayuda");
        expect(screen.getByText("El RFC no corresponde")).toBeInTheDocument();
    });

    it("si el último mensaje es otro, tampoco lo muestra", async () => {
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(conMensaje("Acción Requerida: Cambios en tu cuenta aprobada", new Date()));
        render(await EmpresaInicioPage());
        expect(screen.queryByText("La escuela levantó la suspensión de tu cuenta")).not.toBeInTheDocument();
    });
});
