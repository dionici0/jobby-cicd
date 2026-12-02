// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { EstatusEmpresa, RolUsuario, type Empresa, type User } from "@prisma/client";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: { user: { findUnique: vi.fn() }, empresa: { findUnique: vi.fn() } },
}));
vi.mock("next/navigation", () => ({
    redirect: vi.fn((ruta: string): never => { throw new Error(ruta); }),
    usePathname: () => "/empresa/perfil-empresa/editar/paso-1",
}));
vi.mock("@/components/DashboardShellEmpresa", () => ({
    default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("./paso-1/FormPaso1Empresa", () => ({ default: () => <div>Formulario legal</div> }));
vi.mock("./paso-2/FormPaso2Empresa", () => ({ default: () => <div>Formulario contacto</div> }));
vi.mock("./paso-3/FormPaso3Empresa", () => ({
    default: ({ perfilCompleto }: { perfilCompleto?: boolean }) => <div>Formulario marketing{perfilCompleto ? " (verificada)" : ""}</div>,
}));
vi.mock("./paso-2/FormTelefonoEmpresa", () => ({ default: () => <div>Formulario teléfono</div> }));

import DashboardLayout from "@/app/empresa/(dashboard)/layout";
import EditarLayout from "./layout";
import Paso1Page from "./paso-1/page";
import Paso2Page from "./paso-2/page";
import Paso3Page from "./paso-3/page";
import { getSession } from "@/lib/session";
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
const cuenta: User & { estudiante: null; admin: null } = {
    id: 7, correo: "empresa+otp@example.test", password_hash: "hash-de-prueba",
    rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, estadoCuentaAt: new Date("2026-01-01T00:00:00Z"), estadoCuentaMotivo: null, estadoCuentaPorId: null, sesionVersion: 0, verifiedAt: new Date("2026-09-01"),
    otpCode: null, otpExpiresAt: null, ultimo_reenvio_at: null, intentos_reenvio: 0, intentos_otp_fallidos: 0,
    deletedAt: null, scheduledDeletionAt: null,
    aceptaTerminos: true, terminosAceptadosAt: new Date("2026-09-01"), aceptaNotificacionesEmpleo: false,
    createdAt: new Date("2026-09-01"), updatedAt: new Date("2026-09-01"),
    estudiante: null, admin: null,
};
// RN-EMP-11: la aprobada entra a editar su perfil público; sus datos de verificación se ven sin editar
const entradas = [
    { nombre: "DashboardLayout", edicion: false, contenido: "Contenido", contenidoAprobada: "Contenido", ejecutar: () => DashboardLayout({ children: <p>Contenido</p> }) },
    { nombre: "EditarLayout", edicion: true, contenido: "Contenido", contenidoAprobada: "Contenido", ejecutar: () => EditarLayout({ children: <p>Contenido</p> }) },
    { nombre: "Paso1Page", edicion: true, contenido: "Formulario legal", contenidoAprobada: /Tu empresa ya está verificada\. Para cambiar la razón social/, ejecutar: Paso1Page },
    { nombre: "Paso2Page", edicion: true, contenido: "Formulario contacto", contenidoAprobada: "Formulario teléfono", ejecutar: Paso2Page },
    { nombre: "Paso3Page", edicion: true, contenido: "Formulario marketing", contenidoAprobada: "Formulario marketing (verificada)", ejecutar: Paso3Page },
];

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ userId: cuenta.id });
    const usuario = { ...cuenta, empresa };
    const datos = { ...empresa, constanciaFiscal: null };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);
    vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
});

describe.each(entradas)("Autorizacion de $nombre", (entrada) => {
    it.each([
        [EstatusEmpresa.SIN_ENVIAR, true],
        // RN-EMP-13 (DEC-016): en revisión la empresa no edita
        [EstatusEmpresa.PENDIENTE, false],
        [EstatusEmpresa.REQUIERE_CAMBIOS, true],
        [EstatusEmpresa.APROBADA, "aprobada"],
        [EstatusEmpresa.RECHAZADA, false],
        [EstatusEmpresa.SUSPENDIDA, false],
    ])("respeta D-05 y RN-EMP-11 para %s sin bloquear la consulta del dashboard", async (estatus, editable) => {
        const datos = { ...empresa, estatus_verificacion: estatus, constanciaFiscal: null };
        const usuario = { ...cuenta, empresa: datos };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);

        if (entrada.edicion && !editable) {
            await expect(entrada.ejecutar()).rejects.toThrow("/empresa/inicio?error=locked");
            expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
        } else {
            render(await entrada.ejecutar());
            expect(screen.getByText(editable === "aprobada" ? entrada.contenidoAprobada : entrada.contenido)).toBeInTheDocument();
        }
        expect(prisma.user.findUnique).toHaveBeenCalledWith({
            where: { id: cuenta.id },
            select: {
                id: true, correo: true, rol: true, estadoCuenta: true, verifiedAt: true, deletedAt: true,
                estudiante: true, empresa: true, admin: true,
            },
        });
    });

    it.each([
        { caso: "inactiva", cambios: { estadoCuenta: "DESACTIVADA" as const } },
        { caso: "eliminada", cambios: { deletedAt: new Date("2026-09-01"), estadoCuenta: "BAJA_SOLICITADA" as const } },
        { caso: "rol ESTUDIANTE", cambios: { rol: RolUsuario.ESTUDIANTE } },
        { caso: "rol ADMIN", cambios: { rol: RolUsuario.ADMIN } },
    ])("rechaza cuenta $caso antes de redirigir a OTP", async ({ cambios }) => {
        const usuario = { ...cuenta, ...cambios, verifiedAt: null, empresa };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        await expect(entrada.ejecutar()).rejects.toThrow("/login?tipo=empresa");
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });

    it("rechaza sin sesion antes de consultar Prisma", async () => {
        vi.mocked(getSession).mockResolvedValue(null);
        await expect(entrada.ejecutar()).rejects.toThrow("/login?tipo=empresa");
        expect(prisma.user.findUnique).not.toHaveBeenCalled();
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });

    it("rechaza una cuenta sin perfil empresarial", async () => {
        const usuario = { ...cuenta, empresa: null };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);
        await expect(entrada.ejecutar()).rejects.toThrow("/login?tipo=empresa");
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });

    it("mantiene la redireccion OTP antes del bloqueo por estado", async () => {
        const usuario = { ...cuenta, verifiedAt: null, estadoCuenta: "PENDIENTE" as const, empresa: { ...empresa, estatus_verificacion: EstatusEmpresa.APROBADA } };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        await expect(entrada.ejecutar()).rejects.toThrow(/^\/verificar-correo$/);
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });
});

describe("Paso1Page y constancia fiscal", () => {
    it("consulta solo metadatos de la CSF despues de autorizar", async () => {
        render(await Paso1Page());
        expect(prisma.empresa.findUnique).toHaveBeenCalledWith({
            where: { usuarioId: cuenta.id },
            include: { constanciaFiscal: { select: { archivoSubidoAt: true, resultado: true } } },
        });
    });

    it("recomprueba el estado al leer el expediente antes de mostrar el formulario", async () => {
        const datos = { ...empresa, estatus_verificacion: EstatusEmpresa.SUSPENDIDA, constanciaFiscal: null };
        vi.mocked(prisma.empresa.findUnique).mockResolvedValue(datos);
        await expect(Paso1Page()).rejects.toThrow("/empresa/inicio?error=locked");
    });
});

describe("RN-EMP-11 la aprobada ve sus datos de verificación sin editarlos (DEC-017)", () => {
    const aprobada = { ...empresa, estatus_verificacion: EstatusEmpresa.APROBADA, telefono_contacto: "9831234567" };

    beforeEach(() => {
        const usuario = { ...cuenta, empresa: aprobada };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);
    });

    it("RN-EMP-11 el Paso 1 muestra los datos legales, sin la CSF ni el formulario, y lleva al Paso 2", async () => {
        render(await Paso1Page());
        expect(screen.getByText("EPT010101AAA")).toBeInTheDocument();
        expect(screen.queryByText("Formulario legal")).not.toBeInTheDocument();
        expect(screen.getByText(/comunícate con Vinculación de la UT Chetumal/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /Siguiente/ })).toHaveAttribute("href", "/empresa/perfil-empresa/editar/paso-2");
        expect(prisma.empresa.findUnique).not.toHaveBeenCalled();
    });

    it("RN-EMP-11 el Paso 2 muestra el contacto sin editar y enlaza a «Cuenta» para cambiar de responsable", async () => {
        render(await Paso2Page());
        expect(screen.getByText("Ana Perez")).toBeInTheDocument();
        expect(screen.getByText("Reclutadora")).toBeInTheDocument();
        expect(screen.queryByText("Formulario contacto")).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Ir a «Cuenta»" })).toHaveAttribute("href", "/empresa/cuenta");
    });

    it("RN-EMP-11 el título dice «Editar perfil» en lugar de «Completa tu Perfil Empresarial»", async () => {
        render(await EditarLayout({ children: <p>Contenido</p> }));
        expect(screen.getByRole("heading", { name: "Editar perfil" })).toBeInTheDocument();
    });
});

describe("DEC-092 aviso de que los cambios al perfil público quedan registrados", () => {
    it.each([
        { caso: "ya fue aprobada (aunque ahora esté en correcciones)", primeraAprobacionAt: new Date("2026-10-01"), estatus: EstatusEmpresa.REQUIERE_CAMBIOS, avisa: true },
        { caso: "nunca fue aprobada", primeraAprobacionAt: null, estatus: EstatusEmpresa.SIN_ENVIAR, avisa: false },
    ])("DEC-092 la empresa que $caso: avisa=$avisa", async ({ primeraAprobacionAt, estatus, avisa }) => {
        const datos = { ...empresa, estatus_verificacion: estatus, primeraAprobacionAt };
        const usuario = { ...cuenta, empresa: datos };
        vi.mocked(prisma.user.findUnique).mockResolvedValue(usuario);

        render(await EditarLayout({ children: <p>Contenido</p> }));

        expect(screen.queryByText("Los cambios a tu perfil público quedan registrados para la escuela.") !== null).toBe(avisa);
    });
});
