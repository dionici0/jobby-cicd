// @vitest-environment node
// Cambio de correo, nombre comercial y constancia fiscal de una empresa contra PostgreSQL de verdad (RN-EMP-12,
// RN-EMP-16). Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto
// distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const { AsyncLocalStorage } = await import("node:async_hooks");
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const actores = new AsyncLocalStorage<number>();
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, actores };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "10");
    return { url: url.toString(), client: undefined as PrismaClient | undefined, actores };
});

const correos = vi.hoisted(() => ({ enviados: [] as { to: string; message: string; buttonUrl?: string }[] }));

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => {
    const userId = runtime.actores.getStore();
    return userId ? { userId } : null;
}) }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async (opciones: { to: string; message: string; buttonUrl?: string }) => {
    correos.enviados.push(opciones);
    return { success: true };
}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { revisarConstanciaFiscal } from "@/actions/adminEmpresas";
import { GET as descargarConstancia } from "@/app/api/admin/empresas/[id]/constancia-fiscal/route";
import { huellaConstancia } from "./constanciaValidada";
import { desactivarCuenta } from "@/lib/cuentas/desactivacion";
import { borrarConstanciasSinEnviar } from "@/lib/tareaDiaria/constanciasSinEnviar";
import { hoyEnChetumal } from "@/lib/fechasChetumal";
import {
    AVISO_CORREO_EN_USO, cambiarCorreoPorAdmin, confirmarCambioCorreo, solicitarCambioCorreo,
} from "./cambioCorreo";
import { cambiarNombreComercial } from "./nombreComercial";
import { historialEmpresa } from "./historialEmpresa";

const PREFIJO = "kan38-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@empresa.test`;
const PASSWORD = "Contrasena-de-prueba-1";
const ACCIONES = ["EMPRESA_CORREO_CAMBIADO", "EMPRESA_NOMBRE_COMERCIAL_CAMBIADO", "CSF_REVISADA", "CSF_DESCARGADA", "CSF_BORRADA_SIN_ENVIAR"];
const CONTACTO_NUEVO = { nombre: "luis", apellidoPaterno: "gómez", apellidoMaterno: "", cargo: "gerente de talento", autorizado: true };

function codigoEnviadoA(destino: string): string {
    const mensaje = correos.enviados.filter((c) => c.to === destino).at(-1)?.message ?? "";
    return /\n\n(\d{6})\n\n/.exec(mensaje)?.[1] ?? "";
}

describe.skipIf(!runtime.url)("cuenta de la empresa en PostgreSQL (RN-EMP-16, RN-EMP-12)", () => {
    const db = () => runtime.client!;
    let secuencia = 0;
    let hashContrasena = "";

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().passwordResetToken.deleteMany({ where: { email: { contains: PREFIJO } } });
        await db().bitacoraAdmin.deleteMany({ where: { accion: { in: ACCIONES } } });
        await db().bitacoraAdmin.deleteMany({ where: { motivo: { contains: PREFIJO } } });
        await db().contadorIntentos.deleteMany({ where: { clave: { startsWith: "cambio-correo:" } } });
        // El historial apunta al admin sin borrado en cascada (la discrepancia de KAN-36 crea uno)
        await db().historialComunicacion.deleteMany({ where: { empresa: { usuario: { correo: { contains: PREFIJO } } } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEmpresa(estatus: "APROBADA" | "SIN_ENVIAR" | "REQUIERE_CAMBIOS" | "PENDIENTE" = "APROBADA") {
        secuencia += 1;
        return db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: hashContrasena, rol: "EMPRESA", estadoCuenta: "ACTIVA" as const,
            verifiedAt: new Date(), sesionVersion: 2,
            empresa: { create: {
                nombre_comercial: `Acme ${secuencia}`, nombre: "Ana", apellidoPaterno: "Pérez", cargo_contacto: "Reclutadora",
                contactoAutorizado: true, fotos_empresa: [], estatus_verificacion: estatus,
            } },
        }, include: { empresa: true } });
    }

    async function crearAdmin(nombre = "admin") {
        return db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const,
            admin: { create: { nombre: "Laura", apellidoPaterno: "Díaz", esSuperAdmin: false } },
        }, include: { admin: true } });
    }

    beforeEach(async () => {
        hashContrasena ||= await bcrypt.hash(PASSWORD, 4);
        correos.enviados.length = 0;
        await limpiar();
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-EMP-16 la empresa cambia su correo: código, sesiones, cola, enlace de recuperación, bitácora y aviso al anterior", async () => {
        const cuenta = await crearEmpresa();
        const anterior = cuenta.correo;
        const nuevo = correo("nuevo-responsable");
        await db().passwordResetToken.create({ data: { email: anterior, tokenHash: `token-${PREFIJO}`, expiresAt: new Date(Date.now() + 600_000) } });
        const base = { tipo: "CAMBIO_ESTATUS", asunto: "a", titulo: "t", mensaje: "m", destinatarioEmail: anterior };
        await db().outboxEvento.create({ data: { ...base, claveDeduplicacion: `${PREFIJO}-pendiente`, estado: "PENDIENTE" } });
        await db().outboxEvento.create({ data: { ...base, claveDeduplicacion: `${PREFIJO}-enviado`, estado: "ENVIADO" } });

        expect(await solicitarCambioCorreo(cuenta.id, { correoNuevo: nuevo, password: PASSWORD })).toEqual({ ok: true, correoNuevo: nuevo });
        const codigo = codigoEnviadoA(nuevo);
        expect(codigo).toMatch(/^\d{6}$/);
        const pendiente = await db().cambioCorreoPendiente.findUniqueOrThrow({ where: { usuarioId: cuenta.id } });
        expect(pendiente.codigoHash).not.toContain(codigo);

        const otro = codigo === "000000" ? "111111" : "000000";
        expect(await confirmarCambioCorreo(cuenta.id, { ...CONTACTO_NUEVO, codigo: otro }))
            .toEqual({ ok: false, incorrecto: true, error: "El código no es correcto. Te quedan 4 intentos." });
        expect((await db().user.findUniqueOrThrow({ where: { id: cuenta.id } })).correo).toBe(anterior);

        expect(await confirmarCambioCorreo(cuenta.id, { ...CONTACTO_NUEVO, codigo })).toEqual({ ok: true, correoNuevo: nuevo, enlaceEnviado: true });

        const usuario = await db().user.findUniqueOrThrow({ where: { id: cuenta.id }, include: { empresa: true } });
        expect(usuario).toMatchObject({ correo: nuevo, sesionVersion: 3 });
        // PM, 2026-11-18: la contraseña anterior deja de servir; la nueva se crea con el enlace del correo nuevo
        expect(await bcrypt.compare(PASSWORD, usuario.password_hash)).toBe(false);
        expect(await db().passwordResetToken.findUnique({ where: { email: nuevo } })).not.toBeNull();
        expect(correos.enviados.find((c) => c.to === nuevo && c.buttonUrl)?.buttonUrl).toMatch(/\/recuperar-contrasena\/confirmar\?token=/);
        expect(usuario.empresa).toMatchObject({ nombre: "Luis", apellidoPaterno: "Gómez", apellidoMaterno: null, cargo_contacto: "Gerente De Talento", contactoAutorizado: true });
        expect(await db().cambioCorreoPendiente.findUnique({ where: { usuarioId: cuenta.id } })).toBeNull();
        expect(await db().passwordResetToken.findUnique({ where: { email: anterior } })).toBeNull();
        expect((await db().outboxEvento.findUniqueOrThrow({ where: { claveDeduplicacion: `${PREFIJO}-pendiente` } })).destinatarioEmail).toBe(nuevo);
        expect((await db().outboxEvento.findUniqueOrThrow({ where: { claveDeduplicacion: `${PREFIJO}-enviado` } })).destinatarioEmail).toBe(anterior);
        const aviso = await db().outboxEvento.findFirstOrThrow({ where: { tipo: "CORREO_CAMBIADO", destinatarioEmail: anterior } });
        expect(aviso.mensaje).not.toContain(nuevo);
        const registros = await db().bitacoraAdmin.findMany({ where: { accion: "EMPRESA_CORREO_CAMBIADO", objetivoId: cuenta.empresa!.id } });
        expect(registros).toHaveLength(1);
        expect(registros[0]).toMatchObject({ actorTipo: "EMPRESA", adminId: null, antes: { correo: anterior }, despues: { correo: nuevo } });
    });

    it("RN-CTA-04 con 8 intentos en paralelo solo se comparan 5, y después ni el correcto sirve", async () => {
        const cuenta = await crearEmpresa();
        const nuevo = correo("paralelo");
        await solicitarCambioCorreo(cuenta.id, { correoNuevo: nuevo, password: PASSWORD });
        const codigo = codigoEnviadoA(nuevo);
        const otro = codigo === "000000" ? "111111" : "000000";

        const resultados = await Promise.all(Array.from({ length: 8 }, () => confirmarCambioCorreo(cuenta.id, { ...CONTACTO_NUEVO, codigo: otro })));
        expect(resultados.every((r) => !r.ok)).toBe(true);
        expect((await db().cambioCorreoPendiente.findUniqueOrThrow({ where: { usuarioId: cuenta.id } })).intentosFallidos).toBe(5);
        expect(await confirmarCambioCorreo(cuenta.id, { ...CONTACTO_NUEVO, codigo })).toMatchObject({ ok: false, agotado: true });
        expect((await db().user.findUniqueOrThrow({ where: { id: cuenta.id } })).correo).toBe(cuenta.correo);
    });

    it("RN-EMP-16 si otra cuenta toma el correo nuevo antes de confirmar, no cambia nada", async () => {
        const cuenta = await crearEmpresa();
        const nuevo = correo("disputado");
        await solicitarCambioCorreo(cuenta.id, { correoNuevo: nuevo, password: PASSWORD });
        const codigo = codigoEnviadoA(nuevo);
        await db().user.create({ data: { correo: nuevo, password_hash: "x", rol: "ESTUDIANTE" } });

        expect(await confirmarCambioCorreo(cuenta.id, { ...CONTACTO_NUEVO, codigo })).toEqual({ ok: false, error: AVISO_CORREO_EN_USO });
        expect(await db().user.findUniqueOrThrow({ where: { id: cuenta.id }, include: { empresa: true } }))
            .toMatchObject({ correo: cuenta.correo, sesionVersion: 2, empresa: { nombre: "Ana" } });
        expect(await db().bitacoraAdmin.count({ where: { accion: "EMPRESA_CORREO_CAMBIADO" } })).toBe(0);
    });

    it("RN-EMP-16 el admin cambia el correo: la contraseña anterior deja de servir y al correo nuevo le llega el enlace", async () => {
        const admin = await crearAdmin();
        const cuenta = await crearEmpresa();
        const nuevo = correo("rh-nuevo");
        const resultado = await cambiarCorreoPorAdmin(admin.id, cuenta.empresa!.id, {
            correoNuevo: nuevo, nombre: "marta", apellidoPaterno: "ruiz", cargo: "directora", motivo: `Perdió el acceso (${PREFIJO})`, confirmado: true,
        });
        expect(resultado).toEqual({ correoNuevo: nuevo, enlaceEnviado: true });

        const usuario = await db().user.findUniqueOrThrow({ where: { id: cuenta.id } });
        expect(usuario).toMatchObject({ correo: nuevo, sesionVersion: 3 });
        expect(await bcrypt.compare(PASSWORD, usuario.password_hash)).toBe(false);
        expect(await db().passwordResetToken.findUnique({ where: { email: nuevo } })).not.toBeNull();
        expect(correos.enviados.find((c) => c.to === nuevo)?.buttonUrl).toMatch(/\/recuperar-contrasena\/confirmar\?token=/);
        expect(await db().bitacoraAdmin.findFirst({ where: { accion: "EMPRESA_CORREO_CAMBIADO", objetivoId: cuenta.empresa!.id } }))
            .toMatchObject({ actorTipo: "ADMIN", adminId: admin.admin!.id });
    });

    it("RN-EMP-16 el cambio por el admin y una desactivación a la vez terminan sin interbloqueo", async () => {
        const admin = await crearAdmin();
        const otroAdmin = await crearAdmin("admin2");
        for (let ronda = 0; ronda < 3; ronda++) {
            const cuenta = await crearEmpresa();
            const resultados = await Promise.allSettled([
                cambiarCorreoPorAdmin(admin.id, cuenta.empresa!.id, {
                    correoNuevo: correo(`cruce${ronda}`), nombre: "Marta", apellidoPaterno: "Ruiz", cargo: "Directora",
                    motivo: `Cruce ${ronda} (${PREFIJO})`, confirmado: true,
                }),
                desactivarCuenta(otroAdmin.id, cuenta.id, `Desactivación ${ronda} (${PREFIJO})`),
            ]);
            for (const resultado of resultados) {
                if (resultado.status === "rejected") expect(String(resultado.reason)).not.toMatch(/deadlock|40P01/i);
            }
            expect(resultados[1].status).toBe("fulfilled");
            const final = await db().user.findUniqueOrThrow({ where: { id: cuenta.id } });
            expect(final.estadoCuenta).toBe("DESACTIVADA");
        }
    });

    it("RN-EMP-16 el nombre comercial cambia con su motivo en la bitácora", async () => {
        const admin = await crearAdmin();
        const cuenta = await crearEmpresa();
        await cambiarNombreComercial(admin.id, cuenta.empresa!.id, { nombreComercial: "Acme Renovada", motivo: `Cambió de marca (${PREFIJO})` });
        expect((await db().empresa.findUniqueOrThrow({ where: { id: cuenta.empresa!.id } })).nombre_comercial).toBe("Acme Renovada");
        expect((await historialEmpresa(cuenta.empresa!.id))[0]).toMatchObject({
            titulo: "Cambio de nombre comercial", detalle: `Acme ${secuencia} → Acme Renovada`, quien: "Laura Díaz",
        });
    });

    it("RN-EMP-12 la CSF que no se envió se borra a los 30 días; la enviada y la reciente se quedan", async () => {
        const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);
        const vieja = await crearEmpresa("SIN_ENVIAR");
        const reciente = await crearEmpresa("REQUIERE_CAMBIOS");
        const enviada = await crearEmpresa("PENDIENTE");
        for (const [cuenta, dias] of [[vieja, 31], [reciente, 10], [enviada, 40]] as const) {
            await db().documentoVerificacionEmpresa.create({ data: { empresaId: cuenta.empresa!.id, archivoBase64: "JVBERi0=", archivoSubidoAt: hace(dias) } });
        }

        const resultado = await borrarConstanciasSinEnviar({ hoy: hoyEnChetumal(), presupuesto: { agotado: () => false } });
        expect(resultado).toMatchObject({ procesados: 1, fallidos: 0 });

        const documento = (empresaId: number) => db().documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId } });
        expect(await documento(vieja.empresa!.id)).toMatchObject({ archivoBase64: null, archivoSubidoAt: null });
        expect((await documento(reciente.empresa!.id)).archivoBase64).not.toBeNull();
        expect((await documento(enviada.empresa!.id)).archivoBase64).not.toBeNull();
        expect(await historialEmpresa(vieja.empresa!.id)).toEqual([
            expect.objectContaining({ titulo: "Constancia fiscal borrada", quien: "Sistema" }),
        ]);
    });

    it("RN-EMP-12 DEC-092 la descarga y cada revisión de la CSF quedan en el historial, con su huella, y se conserva la validada", async () => {
        const admin = await crearAdmin();
        const cuenta = await crearEmpresa("PENDIENTE");
        const empresaId = cuenta.empresa!.id;
        const subir = () => db().documentoVerificacionEmpresa.upsert({
            where: { empresaId },
            create: { empresaId, archivoBase64: "JVBERi0=", archivoSubidoAt: new Date() },
            update: { archivoBase64: "JVBERi0=", archivoSubidoAt: new Date(), resultado: "PENDIENTE", revisadaAt: null, revisadaPorId: null },
        });

        await subir();
        const pedido = { nextUrl: new URL(`http://localhost:3000/api/admin/empresas/${empresaId}/constancia-fiscal`) } as NextRequest;
        const respuesta = await runtime.actores.run(admin.id, () => descargarConstancia(pedido, { params: Promise.resolve({ id: String(empresaId) }) }));
        expect(respuesta.status).toBe(200);
        expect(await runtime.actores.run(admin.id, () => revisarConstanciaFiscal(empresaId, false, "La razón social no coincide"))).toEqual({ success: true });
        // KAN-36: la discrepancia la regresó a correcciones; la empresa corrige, sube otra y reenvía
        await db().empresa.update({ where: { id: empresaId }, data: { estatus_verificacion: "PENDIENTE" } });
        await subir();
        expect(await runtime.actores.run(admin.id, () => revisarConstanciaFiscal(empresaId, true))).toEqual({ success: true });

        const huella = `Huella ${huellaConstancia("JVBERi0=").slice(0, 12)}…`;
        const historial = await historialEmpresa(empresaId);
        expect(historial.map((r) => [r.titulo, r.detalle, r.quien])).toEqual([
            ["Revisión de la constancia fiscal", `Coincide con el expediente · ${huella}`, "Laura Díaz"],
            // KAN-47: la discrepancia también la pasó a correcciones en la misma acción
            ["Revisión de la constancia fiscal", `No coincide: se pidió corregir · En revisión → Requiere cambios · ${huella}`, "Laura Díaz"],
            ["Descarga de la constancia fiscal", null, "Laura Díaz"],
        ]);
        // DEC-092: la que espera revisión se vació y la que coincidió quedó como la última validada
        expect(await db().documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId } })).toMatchObject({
            archivoBase64: null, resultado: "VALIDADA", validadaBase64: "JVBERi0=", validadaSha256: huellaConstancia("JVBERi0="),
        });
    });
});
