// @vitest-environment node
// Admins y superadmin contra PostgreSQL de verdad (RN-ADM-02, RN-ADM-07, DEC-048, DEC-050): crear un admin, que cree
// su contraseña con el enlace, desactivarlo y que dos superadmins no se desactiven uno al otro a la vez. Solo corre con
// JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432).
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "10");
    return { url: url.toString(), client: undefined as PrismaClient | undefined };
});

const correos = vi.hoisted(() => ({ enviados: [] as Array<{ to: string; buttonUrl?: string }> }));

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async (correo: { to: string; buttonUrl?: string }) => {
    correos.enviados.push(correo);
    return { success: true };
}) }));

import { crearAdmin, desactivarAdmin, VIGENCIA_ENLACE_ADMIN_HORAS } from "./personal";
import { restablecerConEnlace } from "@/lib/auth/restablecerContrasena";
import { registrarEnBitacora } from "@/lib/cuentas/bitacora";

const PREFIJO = "kan47-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;

describe.skipIf(!runtime.url)("admins y superadmin en PostgreSQL (RN-ADM-02)", () => {
    const db = () => runtime.client!;
    let secuencia = 0;

    async function limpiar() {
        const admins = await db().admin.findMany({ where: { usuario: { correo: { contains: PREFIJO } } }, select: { id: true } });
        const ids = admins.map((a) => a.id);
        await db().bitacoraAdmin.deleteMany({ where: { OR: [{ adminId: { in: ids } }, { objetivoTipo: "ADMIN", objetivoId: { in: ids } }] } });
        await db().passwordResetToken.deleteMany({ where: { email: { contains: PREFIJO } } });
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearSuperAdmin(nombre: string) {
        secuencia += 1;
        return db().user.create({
            data: {
                correo: correo(`${nombre.toLowerCase()}${secuencia}`), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA",
                verifiedAt: new Date(), admin: { create: { nombre, apellidoPaterno: "Díaz", esSuperAdmin: true } },
            },
            include: { admin: true },
        });
    }

    beforeEach(async () => {
        correos.enviados.length = 0;
        await limpiar();
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-ADM-02 el admin nuevo crea su contraseña con el enlace: queda verificado, activo y el enlace ya no sirve", async () => {
        const superAdmin = await crearSuperAdmin("Laura");
        const antes = Date.now();
        expect(await crearAdmin(superAdmin.id, {
            correo: correo("rosa"), nombre: "Rosa", apellidoPaterno: "Pérez", esSuperAdmin: false,
        })).toEqual({ correo: correo("rosa"), enlaceEnviado: true });

        const nuevo = await db().user.findUniqueOrThrow({ where: { correo: correo("rosa") }, include: { admin: true } });
        expect(nuevo).toMatchObject({ rol: "ADMIN", estadoCuenta: "PENDIENTE", verifiedAt: null });
        expect(nuevo.admin).toMatchObject({ nombre: "Rosa", apellidoPaterno: "Pérez", esSuperAdmin: false });
        const enlace = await db().passwordResetToken.findUniqueOrThrow({ where: { email: correo("rosa") } });
        expect(enlace.expiresAt.getTime() - antes).toBeGreaterThanOrEqual(VIGENCIA_ENLACE_ADMIN_HORAS * 3_600_000 - 5_000);
        expect(await db().bitacoraAdmin.findFirst({ where: { objetivoTipo: "ADMIN", objetivoId: nuevo.admin!.id } }))
            .toMatchObject({ accion: "ADMIN_CREADO", adminId: superAdmin.admin!.id, actorNombre: "Laura Díaz" });

        const token = new URL(correos.enviados[0].buttonUrl!).searchParams.get("token")!;
        expect(await restablecerConEnlace(token, "Segura1234")).toEqual({ ok: true, rol: "ADMIN" });
        const activo = await db().user.findUniqueOrThrow({ where: { id: nuevo.id } });
        expect(activo.estadoCuenta).toBe("ACTIVA");
        expect(activo.verifiedAt).toBeInstanceOf(Date);
        expect(await bcrypt.compare("Segura1234", activo.password_hash)).toBe(true);
        expect(await restablecerConEnlace(token, "OtraClave123")).toEqual({ ok: false, error: "El enlace es inválido o ya ha sido utilizado." });
    });

    it("RN-ADM-02 desactivarlo corta sus sesiones y lo que hizo se conserva", async () => {
        const superAdmin = await crearSuperAdmin("Laura");
        const otro = await crearSuperAdmin("Pedro");
        await registrarEnBitacora(db(), {
            actor: { tipo: "ADMIN", adminId: otro.admin!.id }, accion: "CSF_DESCARGADA", objetivoTipo: "EMPRESA", objetivoId: 999_999,
        });

        await desactivarAdmin(superAdmin.id, otro.admin!.id, "Dejó Vinculación");
        const cuenta = await db().user.findUniqueOrThrow({ where: { id: otro.id } });
        expect(cuenta).toMatchObject({ estadoCuenta: "DESACTIVADA", estadoCuentaMotivo: "Dejó Vinculación", sesionVersion: otro.sesionVersion + 1 });
        expect(await db().bitacoraAdmin.count({ where: { adminId: otro.admin!.id } })).toBe(1);
        expect(await db().bitacoraAdmin.findFirst({ where: { accion: "ADMIN_DESACTIVADO", objetivoId: otro.admin!.id } }))
            .toMatchObject({ actorNombre: "Laura Díaz", antes: { estadoCuenta: "ACTIVA" }, despues: { estadoCuenta: "DESACTIVADA" } });
        await db().bitacoraAdmin.deleteMany({ where: { objetivoId: 999_999 } });
    });

    it("RN-NOT-05 al desactivarlo, los correos que esperaban salir hacia él ya no salen (revisión de KAN-43)", async () => {
        const superAdmin = await crearSuperAdmin("Laura");
        const otro = await crearSuperAdmin("Pedro");
        const pendiente = await db().outboxEvento.create({ data: {
            tipo: "SOLICITUD_EMPRESA", destinatarioEmail: otro.correo, asunto: "Solicitud por revisar: Hotel",
            titulo: "Una empresa espera tu revisión", mensaje: "Prueba", claveDeduplicacion: `${PREFIJO}:solicitud:${otro.id}`,
        } });

        await desactivarAdmin(superAdmin.id, otro.admin!.id, "Dejó Vinculación");
        expect(await db().outboxEvento.findUniqueOrThrow({ where: { id: pendiente.id } })).toMatchObject({ estado: "OMITIDO" });
    });

    it("RN-ADM-02 si lo desactivan antes de que use su enlace, el enlace ya no sirve y la cuenta no se activa", async () => {
        const superAdmin = await crearSuperAdmin("Laura");
        await crearAdmin(superAdmin.id, { correo: correo("luis"), nombre: "Luis", apellidoPaterno: "Mora", esSuperAdmin: false });
        const nuevo = await db().admin.findFirstOrThrow({ where: { usuario: { correo: correo("luis") } } });
        const token = new URL(correos.enviados[0].buttonUrl!).searchParams.get("token")!;

        await desactivarAdmin(superAdmin.id, nuevo.id, "Ya no entra a Vinculación");
        expect(await restablecerConEnlace(token, "Segura1234")).toEqual({ ok: false, error: "El enlace es inválido o ya ha sido utilizado." });
        expect(await db().user.findUniqueOrThrow({ where: { correo: correo("luis") } }))
            .toMatchObject({ estadoCuenta: "DESACTIVADA", verifiedAt: null });
    });

    it("RN-ADM-02 dos superadmins que se desactivan uno al otro a la vez: solo uno lo logra y queda un superadmin activo", async () => {
        const a = await crearSuperAdmin("Ana");
        const b = await crearSuperAdmin("Beto");
        const resultados = await Promise.allSettled([
            desactivarAdmin(a.id, b.admin!.id, "Prueba"),
            desactivarAdmin(b.id, a.admin!.id, "Prueba"),
        ]);
        expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        const activos = await db().user.count({ where: { id: { in: [a.id, b.id] }, estadoCuenta: "ACTIVA" } });
        expect(activos).toBe(1);
    });

    it("RN-ADM-02 un correo que ya tiene cuenta no se usa para otro admin", async () => {
        const superAdmin = await crearSuperAdmin("Laura");
        await expect(crearAdmin(superAdmin.id, {
            correo: superAdmin.correo, nombre: "Rosa", apellidoPaterno: "Pérez", esSuperAdmin: false,
        })).rejects.toThrow("Ese correo ya tiene una cuenta en Joby.");
        expect(correos.enviados).toHaveLength(0);
    });
});
