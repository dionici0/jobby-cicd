// @vitest-environment node
// Revisión de la empresa contra PostgreSQL de verdad (RN-EMP-03, RN-EMP-04, RN-EMP-10, RN-EMP-13, RN-EMP-18,
// RN-ADM-03): cada decisión cambia estado, CSF, historial y cola en una sola operación. Solo corre con
// JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432).
import type { PrismaClient } from "@prisma/client";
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
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async () => ({ success: true })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { aprobarEmpresa, reactivarEmpresa, rechazarEmpresa, revisarConstanciaFiscal, suspenderEmpresa } from "./adminEmpresas";
import { enviarSolicitudVerificacion, guardarConstanciaFiscal } from "./perfilEmpresa";
import { historialEmpresa } from "@/lib/empresas/historialEmpresa";

const PREFIJO = "kan36-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@empresa.test`;
const PDF = Buffer.from("%PDF-1.4\n%prueba\n").toString("base64");

describe.skipIf(!runtime.url)("revisión de la empresa en PostgreSQL (RN-EMP-04, RN-ADM-03)", () => {
    const db = () => runtime.client!;
    let secuencia = 0;
    let adminId = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().bitacoraAdmin.deleteMany({ where: { accion: "CSF_REVISADA" } });
        // KAN-47: lo que estas pruebas dejan en la bitácora sobre sus empresas
        const empresas = await db().empresa.findMany({ where: { usuario: { correo: { contains: PREFIJO } } }, select: { id: true } });
        await db().bitacoraAdmin.deleteMany({ where: { objetivoTipo: "EMPRESA", objetivoId: { in: empresas.map((e) => e.id) } } });
        // El historial apunta al admin sin borrado en cascada
        await db().historialComunicacion.deleteMany({ where: { empresa: { usuario: { correo: { contains: PREFIJO } } } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEmpresa(estatus: "SIN_ENVIAR" | "PENDIENTE" | "APROBADA" | "REQUIERE_CAMBIOS" | "RECHAZADA", cambios: Record<string, unknown> = {}) {
        secuencia += 1;
        return db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: `Acme ${secuencia}`, razon_social: "Acme SA", rfc: `ACM0101${String(secuencia).padStart(2, "0")}AB1`,
                estado: "Quintana Roo", municipio: "Bacalar", nombre: "Ana", apellidoPaterno: "Pérez", cargo_contacto: "RH",
                contactoAutorizado: true, descripcion: "Servicios", logo_url: "data:image/png;base64,AA==", fotos_empresa: ["data:image/png;base64,AA=="],
                estatus_verificacion: estatus, ...cambios,
            } },
        }, include: { empresa: true } });
    }

    async function csf(empresaId: number, datos: Record<string, unknown>) {
        return db().documentoVerificacionEmpresa.create({ data: { empresaId, ...datos } });
    }

    const comoAdmin = <T,>(accion: () => Promise<T>) => runtime.actores.run(adminId, accion);

    beforeEach(async () => {
        await limpiar();
        const admin = await db().user.create({ data: {
            correo: correo("admin"), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const,
            admin: { create: { nombre: "Laura", apellidoPaterno: "Díaz", esSuperAdmin: false } },
        } });
        adminId = admin.id;
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-EMP-18 la discrepancia regresa a correcciones con motivo, historial, correo y bitácora en una operación (DEC-020)", async () => {
        const cuenta = await crearEmpresa("PENDIENTE");
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { archivoBase64: PDF, archivoSubidoAt: new Date() });

        expect(await comoAdmin(() => revisarConstanciaFiscal(empresaId, false, "La razón social no coincide"))).toEqual({ success: true });

        const empresa = await db().empresa.findUniqueOrThrow({ where: { id: empresaId }, include: { constanciaFiscal: true, comunicaciones: true } });
        expect(empresa).toMatchObject({ estatus_verificacion: "REQUIERE_CAMBIOS", motivo_rechazo: "La razón social no coincide" });
        expect(empresa.constanciaFiscal).toMatchObject({ archivoBase64: null, resultado: "CORRECCION_REQUERIDA" });
        expect(empresa.comunicaciones).toEqual([expect.objectContaining({ asunto: "La constancia fiscal no coincide", mensaje: "La razón social no coincide" })]);
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: cuenta.correo, titulo: "Tu constancia fiscal no coincide" } })).toBe(1);
        expect(await db().bitacoraAdmin.findFirst({ where: { accion: "CSF_REVISADA", objetivoId: empresaId } }))
            .toMatchObject({ motivo: "La razón social no coincide", despues: { resultado: "CORRECCION_REQUERIDA" } });
    });

    it("RN-ADM-10 RN-ADM-07 el envío guarda su fecha y su registro; aprobar deja quién lo hizo, con su nombre de ese día (DEC-050, DEC-051)", async () => {
        const cuenta = await crearEmpresa("SIN_ENVIAR");
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { archivoBase64: PDF, archivoSubidoAt: new Date() });

        expect(await runtime.actores.run(cuenta.id, () => enviarSolicitudVerificacion())).toEqual({ success: true });
        const enviada = await db().empresa.findUniqueOrThrow({ where: { id: empresaId } });
        expect(enviada.estatus_verificacion).toBe("PENDIENTE");
        expect(enviada.solicitudEnviadaAt).toBeInstanceOf(Date);
        expect(await db().bitacoraAdmin.findFirst({ where: { objetivoTipo: "EMPRESA", objetivoId: empresaId, accion: "SOLICITUD_ENVIADA" } }))
            .toMatchObject({ actorTipo: "EMPRESA", adminId: null, antes: { estatus: "SIN_ENVIAR" }, despues: { estatus: "PENDIENTE" } });

        // Editar la empresa no cambia la fecha de envío
        await db().empresa.update({ where: { id: empresaId }, data: { descripcion: "Otra descripción" } });
        expect((await db().empresa.findUniqueOrThrow({ where: { id: empresaId } })).solicitudEnviadaAt).toEqual(enviada.solicitudEnviadaAt);

        expect(await comoAdmin(() => revisarConstanciaFiscal(empresaId, true))).toEqual({ success: true });
        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ success: true });
        expect(await db().bitacoraAdmin.findFirst({ where: { objetivoTipo: "EMPRESA", objetivoId: empresaId, accion: "EMPRESA_APROBADA" } }))
            .toMatchObject({ actorTipo: "ADMIN", actorNombre: "Laura Díaz", antes: { estatus: "PENDIENTE" }, despues: { estatus: "APROBADA" } });

        // HZ-36: el historial muestra el nombre que tenía el admin ese día, no el de hoy
        await db().admin.update({ where: { usuarioId: adminId }, data: { apellidoPaterno: "Pérez" } });
        const historial = await historialEmpresa(empresaId);
        expect(historial.map((r) => [r.titulo, r.quien])).toEqual([
            ["Aprobación", "Laura Díaz"],
            ["Revisión de la constancia fiscal", "Laura Díaz"],
            ["Solicitud enviada a revisión", "La empresa"],
        ]);
    });

    it("RN-NOT-05 RN-ADM-08 RN-EMP-06 la solicitud avisa a cada admin activo y aprobar deja el aviso en la campana de la empresa (KAN-43)", async () => {
        const otroAdmin = (nombre: string, estadoCuenta: "ACTIVA" | "DESACTIVADA" | "PENDIENTE") => db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta,
            admin: { create: { nombre, apellidoPaterno: "Prueba", esSuperAdmin: false } },
        } });
        const beto = await otroAdmin("beto", "ACTIVA");
        const desactivado = await otroAdmin("caro", "DESACTIVADA");
        const pendiente = await otroAdmin("dani", "PENDIENTE");
        const cuenta = await crearEmpresa("SIN_ENVIAR");
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { archivoBase64: PDF, archivoSubidoAt: new Date() });

        expect(await runtime.actores.run(cuenta.id, () => enviarSolicitudVerificacion())).toEqual({ success: true });

        for (const activo of [adminId, beto.id]) {
            expect(await db().notificacion.findMany({ where: { usuarioId: activo }, select: { titulo: true, enlace: true } }))
                .toEqual([{ titulo: "Solicitud de empresa por revisar", enlace: `/admin/empresas/${empresaId}` }]);
            expect((await db().bandejaEstado.findUniqueOrThrow({ where: { usuarioId: activo } })).revision).toBeGreaterThanOrEqual(BigInt(1));
        }
        const correosAdmins = await db().outboxEvento.findMany({ where: { tipo: "SOLICITUD_EMPRESA", enlace: `/admin/empresas/${empresaId}` } });
        expect(correosAdmins.map((c) => c.destinatarioEmail).sort()).toEqual([correo("admin"), correo("beto")].sort());
        for (const inactivo of [desactivado.id, pendiente.id]) {
            expect(await db().notificacion.count({ where: { usuarioId: inactivo } })).toBe(0);
        }

        expect(await comoAdmin(() => revisarConstanciaFiscal(empresaId, true))).toEqual({ success: true });
        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ success: true });
        expect(await db().notificacion.findMany({ where: { usuarioId: cuenta.id }, select: { titulo: true, enlace: true } }))
            .toEqual([{ titulo: "¡Tu empresa ha sido verificada!", enlace: "/empresa/inicio" }]);
    });

    it("RN-EMP-10 suspender una aprobada y levantar la suspensión la regresa a aprobada con su CSF validada (DEC-022)", async () => {
        const cuenta = await crearEmpresa("APROBADA", { primeraAprobacionAt: new Date() });
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { resultado: "VALIDADA", revisadaAt: new Date() });

        expect(await comoAdmin(() => suspenderEmpresa(empresaId, "Reporte de fraude"))).toEqual({ success: true });
        expect(await db().empresa.findUniqueOrThrow({ where: { id: empresaId } }))
            .toMatchObject({ estatus_verificacion: "SUSPENDIDA", estatusAntesDeSuspension: "APROBADA" });

        expect(await comoAdmin(() => reactivarEmpresa(empresaId, "Se aclaró el reporte"))).toEqual({ success: true });
        const empresa = await db().empresa.findUniqueOrThrow({ where: { id: empresaId }, include: { constanciaFiscal: true } });
        expect(empresa).toMatchObject({ estatus_verificacion: "APROBADA", estatusAntesDeSuspension: null, motivo_rechazo: null });
        expect(empresa.constanciaFiscal?.resultado).toBe("VALIDADA");
        // RN-ADM-07: las dos acciones quedan en la bitácora y los mensajes guardan el nombre del admin
        const registros = await db().bitacoraAdmin.findMany({ where: { objetivoTipo: "EMPRESA", objetivoId: empresaId }, orderBy: { id: "asc" } });
        expect(registros.map((r) => [r.accion, r.motivo, r.actorNombre])).toEqual([
            ["EMPRESA_SUSPENDIDA", "Reporte de fraude", "Laura Díaz"],
            ["EMPRESA_REACTIVADA", "Se aclaró el reporte", "Laura Díaz"],
        ]);
        expect((await db().historialComunicacion.findMany({ where: { empresaId } })).map((h) => h.adminNombre)).toEqual(["Laura Díaz", "Laura Díaz"]);
    });

    it("RN-ADM-03 en correcciones solo se suspende si ya fue aprobada; al levantarla vuelve a correcciones sin la CSF sin revisar (DEC-047, DEC-063)", async () => {
        const nunca = await crearEmpresa("REQUIERE_CAMBIOS");
        expect(await comoAdmin(() => suspenderEmpresa(nunca.empresa!.id, "Motivo")))
            .toEqual({ error: "Solo se puede suspender una empresa en correcciones si ya había sido aprobada." });

        const cuenta = await crearEmpresa("REQUIERE_CAMBIOS", { primeraAprobacionAt: new Date() });
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { archivoBase64: PDF, archivoSubidoAt: new Date() });
        expect(await comoAdmin(() => suspenderEmpresa(empresaId, "Motivo"))).toEqual({ success: true });
        // PM, 2026-11-19: la CSF subida sin revisar se borra al suspender
        expect(await db().documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId } })).toMatchObject({ archivoBase64: null, archivoSubidoAt: null });

        expect(await comoAdmin(() => reactivarEmpresa(empresaId, "Termina tus correcciones"))).toEqual({ success: true });
        expect(await db().empresa.findUniqueOrThrow({ where: { id: empresaId } }))
            .toMatchObject({ estatus_verificacion: "REQUIERE_CAMBIOS", motivo_rechazo: "Termina tus correcciones" });
    });

    it("RN-EMP-10 reabrir un rechazo la manda a correcciones y pide una CSF nueva", async () => {
        const cuenta = await crearEmpresa("PENDIENTE");
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { resultado: "VALIDADA", revisadaAt: new Date() });
        expect(await comoAdmin(() => rechazarEmpresa(empresaId, "Datos falsos"))).toEqual({ success: true });
        expect(await comoAdmin(() => reactivarEmpresa(empresaId, "Revisamos de nuevo"))).toEqual({ success: true });

        const empresa = await db().empresa.findUniqueOrThrow({ where: { id: empresaId }, include: { constanciaFiscal: true } });
        expect(empresa.estatus_verificacion).toBe("REQUIERE_CAMBIOS");
        expect(empresa.constanciaFiscal).toMatchObject({ resultado: "PENDIENTE", archivoBase64: null, revisadaAt: null });
    });

    it("RN-EMP-03 no aprueba un perfil incompleto; completo, guarda que ya fue aprobada (DEC-028, DEC-047)", async () => {
        const cuenta = await crearEmpresa("PENDIENTE", { logo_url: null });
        const empresaId = cuenta.empresa!.id;
        await csf(empresaId, { resultado: "VALIDADA", revisadaAt: new Date() });
        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ error: "No se puede aprobar todavía. Falta: Logo de la empresa." });

        await db().empresa.update({ where: { id: empresaId }, data: { logo_url: "data:image/png;base64,AA==" } });
        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ success: true });
        const empresa = await db().empresa.findUniqueOrThrow({ where: { id: empresaId } });
        expect(empresa.estatus_verificacion).toBe("APROBADA");
        expect(empresa.primeraAprobacionAt).toBeInstanceOf(Date);
    });

    it("RN-EMP-13 en revisión la empresa no puede reemplazar su CSF, tampoco llamando a la acción directo (DEC-016)", async () => {
        const cuenta = await crearEmpresa("PENDIENTE");
        const empresaId = cuenta.empresa!.id;
        const subida = new Date("2026-11-01T12:00:00Z");
        await csf(empresaId, { archivoBase64: PDF, archivoSubidoAt: subida });

        const formulario = new FormData();
        formulario.set("constanciaFiscal", new File([Buffer.from("%PDF-1.4\n%otra\n")], "otra.pdf", { type: "application/pdf" }));
        expect(await runtime.actores.run(cuenta.id, () => guardarConstanciaFiscal(formulario)))
            .toEqual({ error: "No puedes editar el perfil en el estado actual de la empresa." });
        expect(await db().documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId } })).toMatchObject({ archivoBase64: PDF, archivoSubidoAt: subida });
    });
});
