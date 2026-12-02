import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn<(sql: TemplateStringsArray, ...valores: unknown[]) => Promise<unknown[]>>(async () => []),
        user: { findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
        admin: { findUnique: vi.fn(), count: vi.fn() },
        passwordResetToken: { findUnique: vi.fn(), deleteMany: vi.fn() },
        bitacoraAdmin: { create: vi.fn() },
        outboxEvento: { updateMany: vi.fn() },
    };
    return {
        tx, actor: vi.fn(), upsertToken: vi.fn(), correo: vi.fn(), listar: vi.fn(),
    };
});

vi.mock("@/lib/prisma", () => ({ prisma: { passwordResetToken: { upsert: mocks.upsertToken }, admin: { findMany: mocks.listar } } }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.correo }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "hash-al-azar") } }));
vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (tx: unknown) => unknown) => operacion(mocks.tx),
    bloquearCuentaActor: mocks.actor,
}));

import { crearAdmin, desactivarAdmin, listarAdmins, reactivarAdmin, reenviarEnlaceAdmin, VIGENCIA_ENLACE_ADMIN_HORAS } from "./personal";

const SUPER = 1;
const AHORA = new Date("2026-11-22T18:00:00Z");
const alta = { correo: " Rosa.Diaz@UTChetumal.edu.mx ", nombre: "rosa", apellidoPaterno: "díaz", apellidoMaterno: "", esSuperAdmin: false };

function objetivo(cambios: Record<string, unknown> = {}, usuario: Record<string, unknown> = {}) {
    return {
        id: 9, nombre: "Luis", esSuperAdmin: false, ...cambios,
        usuario: { id: 90, correo: "luis@utchetumal.edu.mx", estadoCuenta: "ACTIVA", verifiedAt: new Date("2026-10-01"), updatedAt: AHORA, ...usuario },
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.tx.$queryRaw.mockResolvedValue([]);
    mocks.actor.mockResolvedValue({ id: SUPER, rol: "ADMIN", admin: { id: 10, esSuperAdmin: true } });
    mocks.tx.user.findUnique.mockResolvedValue(null);
    mocks.tx.user.create.mockResolvedValue({ admin: { id: 11 } });
    mocks.tx.user.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.admin.findUnique.mockResolvedValue(objetivo());
    mocks.tx.admin.count.mockResolvedValue(1);
    mocks.tx.passwordResetToken.findUnique.mockResolvedValue(null);
    mocks.correo.mockResolvedValue({ success: true });
});

describe("crearAdmin (RN-ADM-02, DEC-048)", () => {
    it("RN-ADM-02 crea al admin pendiente, con una contraseña que nadie conoce, y le manda el enlace de 24 horas", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(AHORA);
        expect(await crearAdmin(SUPER, alta)).toEqual({ correo: "rosa.diaz@utchetumal.edu.mx", enlaceEnviado: true });
        // Primero los superadmins y después quien actúa, siempre en el mismo orden
        expect(mocks.tx.$queryRaw.mock.calls[0][0].join("?")).toBe('SELECT id FROM "Admin" WHERE "esSuperAdmin" = true ORDER BY id FOR UPDATE');
        expect(mocks.actor).toHaveBeenCalledWith(mocks.tx, { usuarioId: SUPER, rol: "ADMIN", exigirVerificado: false });
        expect(mocks.tx.user.create).toHaveBeenCalledWith({
            data: {
                correo: "rosa.diaz@utchetumal.edu.mx", password_hash: "hash-al-azar", rol: "ADMIN", estadoCuenta: "PENDIENTE",
                admin: { create: { nombre: "Rosa", apellidoPaterno: "Díaz", apellidoMaterno: null, esSuperAdmin: false } },
            },
            select: { admin: { select: { id: true } } },
        });
        expect(mocks.tx.bitacoraAdmin.create.mock.calls[0][0].data).toMatchObject({
            actorTipo: "ADMIN", adminId: 10, accion: "ADMIN_CREADO", objetivoTipo: "ADMIN", objetivoId: 11,
            despues: { esSuperAdmin: false, estadoCuenta: "PENDIENTE" },
        });
        const token = mocks.upsertToken.mock.calls[0][0];
        expect(token.where).toEqual({ email: "rosa.diaz@utchetumal.edu.mx" });
        expect(token.create.expiresAt).toEqual(new Date(AHORA.getTime() + VIGENCIA_ENLACE_ADMIN_HORAS * 3_600_000));
        const enlace = mocks.correo.mock.calls[0][0];
        expect(enlace).toMatchObject({ to: "rosa.diaz@utchetumal.edu.mx", subject: "Tu acceso al panel de Joby", buttonText: "Crear mi contraseña" });
        expect(enlace.buttonUrl).toMatch(/\/recuperar-contrasena\/confirmar\?token=[0-9a-f]{64}$/);
        expect(enlace.message).toContain("vence en 24 horas");
        vi.useRealTimers();
    });

    it.each([
        ["un correo que no es institucional", { correo: "rosa@gmail.com" }, "Usa un correo institucional (@utchetumal.edu.mx)."],
        ["un subdominio que imita al institucional", { correo: "rosa@utchetumal.edu.mx.evil.com" }, "Usa un correo institucional (@utchetumal.edu.mx)."],
        ["un correo inválido", { correo: "rosa" }, "Escribe un correo válido."],
        ["sin nombre", { nombre: "  " }, "Escribe el nombre."],
        ["sin apellido paterno", { apellidoPaterno: "" }, "Escribe el apellido paterno."],
        ["un campo de más", { password_hash: "x" }, "Unrecognized key"],
    ])("RN-ADM-02 rechaza %s sin abrir la transacción", async (_caso, cambios, error) => {
        await expect(crearAdmin(SUPER, { ...alta, ...cambios })).rejects.toThrow(error);
        expect(mocks.actor).not.toHaveBeenCalled();
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 un correo que ya tiene cuenta no se usa, aunque llegue a la vez que otro alta", async () => {
        mocks.tx.user.findUnique.mockResolvedValue({ id: 5 });
        await expect(crearAdmin(SUPER, alta)).rejects.toThrow("Ese correo ya tiene una cuenta en Joby.");
        mocks.tx.user.findUnique.mockResolvedValue(null);
        mocks.tx.user.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("único", { code: "P2002", clientVersion: "6" }));
        await expect(crearAdmin(SUPER, alta)).rejects.toThrow("Ese correo ya tiene una cuenta en Joby.");
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 un admin normal no crea admins", async () => {
        mocks.actor.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
        await expect(crearAdmin(2, alta)).rejects.toThrow("Solo el superadmin administra al personal.");
        expect(mocks.tx.user.create).not.toHaveBeenCalled();
    });

    it("si el enlace no sale, el admin queda creado y se avisa", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.correo.mockResolvedValue({ success: false, error: "caído" });
        expect(await crearAdmin(SUPER, alta)).toEqual({ correo: "rosa.diaz@utchetumal.edu.mx", enlaceEnviado: false });
        expect(mocks.tx.user.create).toHaveBeenCalled();
    });
});

describe("desactivarAdmin (RN-ADM-02)", () => {
    it("RN-ADM-02 le quita el acceso, corta sus sesiones, borra su enlace y deja registro", async () => {
        await desactivarAdmin(SUPER, 9, " Dejó Vinculación ");
        expect(mocks.tx.user.updateMany).toHaveBeenCalledWith({
            where: { id: 90, estadoCuenta: "ACTIVA", updatedAt: AHORA },
            data: {
                estadoCuenta: "DESACTIVADA", estadoCuentaAt: expect.any(Date), estadoCuentaMotivo: "Dejó Vinculación",
                estadoCuentaPorId: SUPER, sesionVersion: { increment: 1 },
            },
        });
        expect(mocks.tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { email: "luis@utchetumal.edu.mx" } });
        // RN-NOT-05 (revisión de KAN-43): los correos que esperaban salir hacia él, como una solicitud de empresa, ya no salen
        expect(mocks.tx.outboxEvento.updateMany).toHaveBeenCalledWith({
            where: { destinatarioEmail: "luis@utchetumal.edu.mx", estado: { in: ["PENDIENTE", "ERROR"] } }, data: { estado: "OMITIDO" },
        });
        expect(mocks.tx.bitacoraAdmin.create.mock.calls[0][0].data).toMatchObject({
            actorTipo: "ADMIN", adminId: 10, accion: "ADMIN_DESACTIVADO", objetivoTipo: "ADMIN", objetivoId: 9,
            motivo: "Dejó Vinculación", antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" },
        });
    });

    it("RN-ADM-02 exige motivo", async () => {
        await expect(desactivarAdmin(SUPER, 9, "  ")).rejects.toThrow("Escribe el motivo.");
        expect(mocks.actor).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 no se puede desactivar al último superadmin activo", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({ esSuperAdmin: true }));
        mocks.tx.admin.count.mockResolvedValue(0);
        await expect(desactivarAdmin(SUPER, 9, "Motivo")).rejects.toThrow("No puedes desactivar al último superadmin activo.");
        expect(mocks.tx.admin.count).toHaveBeenCalledWith({ where: { esSuperAdmin: true, id: { not: 9 }, usuario: { estadoCuenta: "ACTIVA" } } });
        expect(mocks.tx.user.updateMany).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 un superadmin no se desactiva a sí mismo", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({ esSuperAdmin: true }, { id: SUPER }));
        await expect(desactivarAdmin(SUPER, 9, "Motivo")).rejects.toThrow("No puedes desactivar tu propia cuenta.");
        expect(mocks.tx.user.updateMany).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 un admin normal no desactiva a nadie", async () => {
        mocks.actor.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
        await expect(desactivarAdmin(2, 9, "Motivo")).rejects.toThrow("Solo el superadmin administra al personal.");
    });

    it("no desactiva dos veces ni deja nada a medias si la cuenta cambió", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "DESACTIVADA" }));
        await expect(desactivarAdmin(SUPER, 9, "Motivo")).rejects.toThrow("Este admin ya está desactivado.");
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo());
        mocks.tx.user.updateMany.mockResolvedValue({ count: 0 });
        await expect(desactivarAdmin(SUPER, 9, "Motivo")).rejects.toThrow("La cuenta cambió");
        expect(mocks.tx.bitacoraAdmin.create).not.toHaveBeenCalled();
    });
});

describe("reactivarAdmin (propuesta, KAN-47)", () => {
    it("RN-ADM-02 vuelve a entrar con su contraseña si ya la había creado", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "DESACTIVADA" }));
        expect(await reactivarAdmin(SUPER, 9, "Regresó")).toEqual({ enlaceEnviado: null });
        expect(mocks.tx.user.updateMany.mock.calls[0][0].data).toMatchObject({ estadoCuenta: "ACTIVA", estadoCuentaMotivo: "Regresó" });
        expect(mocks.tx.bitacoraAdmin.create.mock.calls[0][0].data).toMatchObject({ accion: "ADMIN_REACTIVADO", despues: { estadoCuenta: "ACTIVA" } });
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 si nunca creó su contraseña, queda pendiente y se le reenvía el enlace", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "DESACTIVADA", verifiedAt: null }));
        expect(await reactivarAdmin(SUPER, 9, "Regresó")).toEqual({ enlaceEnviado: true });
        expect(mocks.tx.user.updateMany.mock.calls[0][0].data).toMatchObject({ estadoCuenta: "PENDIENTE" });
        expect(mocks.correo).toHaveBeenCalledTimes(1);
    });

    it("solo se reactiva a un admin desactivado", async () => {
        await expect(reactivarAdmin(SUPER, 9, "Regresó")).rejects.toThrow("Este admin no está desactivado.");
    });
});

describe("reenviarEnlaceAdmin (RN-ADM-02, PM 2026-11-22)", () => {
    it("RN-ADM-02 reenvía el enlace a quien todavía no crea su contraseña", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "PENDIENTE", verifiedAt: null }));
        expect(await reenviarEnlaceAdmin(SUPER, 9, AHORA)).toEqual({ correo: "luis@utchetumal.edu.mx", enlaceEnviado: true });
        expect(mocks.upsertToken).toHaveBeenCalledTimes(1);
    });

    it("RN-ADM-02 no lo reenvía a quien ya entra o está desactivado", async () => {
        await expect(reenviarEnlaceAdmin(SUPER, 9, AHORA)).rejects.toThrow("Este admin ya creó su contraseña o está desactivado.");
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "DESACTIVADA", verifiedAt: null }));
        await expect(reenviarEnlaceAdmin(SUPER, 9, AHORA)).rejects.toThrow("Este admin ya creó su contraseña o está desactivado.");
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 si el correo anterior falló, se reenvía al momento: el enlace nuevo reemplaza al anterior", async () => {
        mocks.tx.admin.findUnique.mockResolvedValue(objetivo({}, { estadoCuenta: "PENDIENTE", verifiedAt: null }));
        await reenviarEnlaceAdmin(SUPER, 9, AHORA);
        await reenviarEnlaceAdmin(SUPER, 9, AHORA);
        expect(mocks.correo).toHaveBeenCalledTimes(2);
        const [primero, segundo] = mocks.upsertToken.mock.calls.map(([args]) => args.update.tokenHash);
        expect(primero).not.toBe(segundo);
    });
});

describe("listarAdmins (RN-ADM-02)", () => {
    it("RN-ADM-02 dice el estado de cada admin y cuál es uno mismo, sin teléfonos", async () => {
        const usuario = (estadoCuenta: string, verifiedAt: Date | null, motivo: string | null = null) => ({
            correo: "x@utchetumal.edu.mx", estadoCuenta, verifiedAt, estadoCuentaAt: AHORA, estadoCuentaMotivo: motivo,
        });
        mocks.listar.mockResolvedValue([
            { id: 10, nombre: "Ana", apellidoPaterno: "Paz", esSuperAdmin: true, usuarioId: SUPER, usuario: usuario("ACTIVA", AHORA) },
            { id: 11, nombre: "Rosa", apellidoPaterno: "Díaz", esSuperAdmin: false, usuarioId: 5, usuario: usuario("PENDIENTE", null) },
            { id: 12, nombre: "Luis", apellidoPaterno: "Mora", esSuperAdmin: false, usuarioId: 6, usuario: usuario("DESACTIVADA", AHORA, "Se fue") },
        ]);
        const admins = await listarAdmins(SUPER);
        expect(admins.map(({ nombre, estado, esUnoMismo, motivo }) => ({ nombre, estado, esUnoMismo, motivo }))).toEqual([
            { nombre: "Ana Paz", estado: "ACTIVO", esUnoMismo: true, motivo: null },
            { nombre: "Rosa Díaz", estado: "SIN_CONTRASENA", esUnoMismo: false, motivo: null },
            { nombre: "Luis Mora", estado: "DESACTIVADO", esUnoMismo: false, motivo: "Se fue" },
        ]);
        expect(JSON.stringify(mocks.listar.mock.calls[0][0].select)).not.toContain("telefono");
    });
});
