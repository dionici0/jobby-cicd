import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    findUnique: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));

import { getUsuarioAutenticado } from "./requireUser";

type UsuarioConPerfiles = Prisma.UserGetPayload<{
    include: { estudiante: true; empresa: true; admin: true };
}>;

function usuarioFixture(): UsuarioConPerfiles {
    const fecha = new Date("2026-06-15T12:00:00Z");
    return {
        id: 7,
        correo: "cuenta@example.test",
        password_hash: "hash_de_prueba",
        rol: "EMPRESA",
        estadoCuenta: "ACTIVA" as const, estadoCuentaAt: new Date("2026-01-01T00:00:00Z"), estadoCuentaMotivo: null, estadoCuentaPorId: null, sesionVersion: 0,
        verifiedAt: fecha,
        deletedAt: null,
        scheduledDeletionAt: null,
        otpCode: null,
        otpExpiresAt: null,
        ultimo_reenvio_at: null,
        intentos_reenvio: 0, intentos_otp_fallidos: 0,
        aceptaTerminos: true,
        terminosAceptadosAt: fecha,
        aceptaNotificacionesEmpleo: false,
        createdAt: fecha,
        updatedAt: fecha,
        estudiante: null,
        empresa: null,
        admin: null,
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.getSession.mockResolvedValue({ userId: 7 });
    mocks.findUnique.mockResolvedValue(usuarioFixture());
});

describe("getUsuarioAutenticado", () => {
    it("rechaza sin sesion sin consultar Prisma", async () => {
        mocks.getSession.mockResolvedValue(null);
        expect(await getUsuarioAutenticado()).toBeNull();
        expect(mocks.findUnique).not.toHaveBeenCalled();
    });

    it("rechaza una cuenta inexistente aunque la cookie sea valida", async () => {
        mocks.findUnique.mockResolvedValue(null);
        expect(await getUsuarioAutenticado()).toBeNull();
    });

    it.each([
        { estadoCuenta: "DESACTIVADA" as const },
        { deletedAt: new Date("2026-06-15T12:00:00Z"), estadoCuenta: "BAJA_SOLICITADA" as const },
    ])("rechaza cuentas inactivas o eliminadas: %o", async (cambio) => {
        mocks.findUnique.mockResolvedValue({ ...usuarioFixture(), ...cambio });
        expect(await getUsuarioAutenticado({ exigirVerificado: false })).toBeNull();
    });

    it("exige correo verificado de forma predeterminada", async () => {
        mocks.findUnique.mockResolvedValue({ ...usuarioFixture(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const });
        expect(await getUsuarioAutenticado()).toBeNull();
    });

    it.each(["ESTUDIANTE", "EMPRESA", "ADMIN"] as const)(
        "conserva el opt-out explicito de verificacion para %s",
        async (rol) => {
            mocks.findUnique.mockResolvedValue({ ...usuarioFixture(), rol, verifiedAt: null });
            expect(await getUsuarioAutenticado({ rolesPermitidos: [rol], exigirVerificado: false }))
                .toMatchObject({ id: 7, rol, verifiedAt: null });
        },
    );

    it("rechaza un rol distinto al permitido", async () => {
        expect(await getUsuarioAutenticado({ rolesPermitidos: ["ESTUDIANTE"] })).toBeNull();
    });

    it("permite autenticar sin imponer aprobacion empresarial global", async () => {
        expect(await getUsuarioAutenticado({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false }))
            .toMatchObject({ id: 7, rol: "EMPRESA", estudiante: null, empresa: null, admin: null });
    });

    it.each([true, false])("no consulta password u OTP al cargar detalles=%s", async (incluirDetalles) => {
        await getUsuarioAutenticado({ incluirDetalles });
        expect(mocks.findUnique).toHaveBeenCalledWith({
            where: { id: 7 },
            select: expect.objectContaining({ id: true, correo: true, rol: true }),
        });
        const consulta: { select: Record<string, unknown> } = mocks.findUnique.mock.calls[0][0];
        expect(consulta.select).not.toHaveProperty("password_hash");
        expect(consulta.select).not.toHaveProperty("otpCode");
        expect(consulta.select).not.toHaveProperty("otpExpiresAt");
    });
});
