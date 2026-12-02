// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { EstatusEmpresa, type Empresa } from "@prisma/client";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findMany: vi.fn() }, perfilComunidad: { findUnique: vi.fn() } } }));
vi.mock("@/actions/comunidad/publicaciones", () => ({ obtenerMuroComunidadAction: vi.fn() }));
vi.mock("@/components/comunidad/MuroClient", () => ({ default: () => <div>Muro de prueba</div> }));
vi.mock("@/components/comunidad/CrearPublicacionModal", () => ({ default: () => <button>Publicar empresa</button> }));
vi.mock("@/components/comunidad/CrearPublicacionEstudianteModal", () => ({ default: () => <button>Publicar estudiante</button> }));

import ComunidadPage from "./page";
import EmpresaComunidadPage from "@/app/empresa/(dashboard)/comunidad/page";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import { prisma } from "@/lib/prisma";

const fecha = new Date("2026-09-01");
const empresa: Empresa = {
    id: 1, usuarioId: 7, nombre_comercial: "Empresa de prueba", descripcion: null,
    logo_url: null, banner_url: null, sitio_web: null, enlaces: null,
    razon_social: "Empresa de prueba", rfc: "EPT010101AAA", estado: "Quintana Roo", municipio: "Chetumal",
    nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null, cargo_contacto: "Reclutadora",
    telefono_contacto: null, contactoAutorizado: true, contactoAutorizadoAt: fecha,
    fotos_empresa: [], estatus_verificacion: "APROBADA", motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
    createdAt: fecha, updatedAt: fecha,
};
const paginas = [
    { nombre: "ComunidadPage", ejecutar: ComunidadPage },
    { nombre: "EmpresaComunidadPage", ejecutar: EmpresaComunidadPage },
];

beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(obtenerMuroComunidadAction).mockResolvedValue({ publicaciones: [], siguienteCursor: null });
    vi.mocked(prisma.vacante.findMany).mockResolvedValue([]);
});

describe.each(paginas)("$nombre", ({ ejecutar }) => {
    it.each(Object.values(EstatusEmpresa))("captura empresa nullable y respeta el estado %s", async (estatus) => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: 7, correo: "empresa@example.test", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const,
            verifiedAt: fecha, deletedAt: null, estudiante: null, admin: null,
            empresa: { ...empresa, estatus_verificacion: estatus },
        });

        render(await ejecutar());

        expect(screen.getByText("Muro de prueba")).toBeInTheDocument();
        if (estatus === "APROBADA") {
            expect(prisma.vacante.findMany).toHaveBeenCalledWith({
                where: { empresaId: empresa.id, estatus: "ABIERTA" },
                select: { id: true, titulo: true }, orderBy: { createdAt: "desc" },
            });
            expect(screen.getByRole("button", { name: "Publicar empresa" })).toBeInTheDocument();
        } else {
            expect(prisma.vacante.findMany).not.toHaveBeenCalled();
            expect(screen.queryByRole("button", { name: "Publicar empresa" })).not.toBeInTheDocument();
        }
    });

    it("conserva el muro publico cuando no hay usuario", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(null);
        render(await ejecutar());

        expect(screen.getByText("Muro de prueba")).toBeInTheDocument();
        expect(prisma.vacante.findMany).not.toHaveBeenCalled();
    });

    it("conserva el fallback de usuario sin empresa", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: 7, correo: "admin@example.test", rol: "ADMIN", estadoCuenta: "ACTIVA" as const,
            verifiedAt: fecha, deletedAt: null, estudiante: null, empresa: null,
            admin: {
                id: 11, usuarioId: 7, nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
                telefono: null, esSuperAdmin: false, createdAt: fecha, updatedAt: fecha,
            },
        });
        render(await ejecutar());

        expect(screen.getByText("Muro de prueba")).toBeInTheDocument();
        expect(prisma.vacante.findMany).not.toHaveBeenCalled();
    });
});

describe("DEC-096 la comunidad en beta", () => {
    const estudiante = {
        id: 9, correo: "al@utchetumal.edu.mx", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const,
        verifiedAt: fecha, deletedAt: null, empresa: null, admin: null, estudiante: { id: 3 },
    };

    it.each(paginas)("$nombre dice que la comunidad está en beta", async ({ ejecutar }) => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(estudiante as never);
        render(await ejecutar());
        expect(screen.getByText("Beta")).toBeInTheDocument();
        expect(screen.getByText(/está en beta: la estamos probando y puede cambiar/)).toBeInTheDocument();
    });

    it("HZ-69 sin «Presencia Social» el estudiante ve cómo activarla, en lugar de un botón de publicar que falla", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(estudiante as never);
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue({ presenciaSocialActiva: false } as never);

        render(await ComunidadPage());

        expect(screen.queryByRole("button", { name: "Publicar estudiante" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Configuración" })).toHaveAttribute("href", "/configuracion");
        expect(prisma.perfilComunidad.findUnique).toHaveBeenCalledWith({ where: { estudianteId: 3 }, select: { presenciaSocialActiva: true } });
    });

    it("con «Presencia Social» activa puede publicar y no ve el aviso", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(estudiante as never);
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue({ presenciaSocialActiva: true } as never);

        render(await ComunidadPage());

        expect(screen.getByRole("button", { name: "Publicar estudiante" })).toBeInTheDocument();
        expect(screen.queryByText(/activa «Presencia Social en Joby»/)).not.toBeInTheDocument();
    });
});
