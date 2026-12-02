// @vitest-environment node
// Correos al momento contra PostgreSQL de verdad (RN-NOT-01, KAN-29): lo que una acción encola sale después de
// responder, en varios lotes si hace falta; lo que falla queda en la cola para la tarea diaria. También el registro que
// se deshace si su código no sale (HZ-96). Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 60000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const { AsyncLocalStorage } = await import("node:async_hooks");
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const actores = new AsyncLocalStorage<number>();
    const pendientes: Array<() => unknown> = [];
    if (!elegida) return { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, actores, pendientes };
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "10");
    return { url: url.toString(), client: undefined as PrismaClient | undefined, actores, pendientes };
});

const mocks = vi.hoisted(() => ({ sendEmail: vi.fn() }));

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
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({
    cookies: vi.fn(async () => ({ get: () => undefined, set: vi.fn(), delete: vi.fn() })),
    headers: vi.fn(async () => ({ get: () => null })),
}));
// `after()` guarda lo que correría después de responder; la prueba lo corre cuando quiere
vi.mock("next/server", async (original) => ({
    ...(await original<typeof import("next/server")>()),
    after: (tarea: () => unknown) => { runtime.pendientes.push(tarea); },
}));

import { cerrarVacanteAction } from "@/actions/vacantes";
import { registrarEstudiante } from "@/actions/registro";
import { registrarEmpresa } from "@/actions/registroEmpresa";
import { deshacerRegistroSinCodigo } from "@/lib/postulaciones/cascadasCuenta";
import { NO_SE_ENVIO_CODIGO } from "@/lib/registro/codigoVerificacion";
import { reintentarCorreos } from "@/lib/tareaDiaria/colas";
import { crearPresupuesto } from "@/lib/tareaDiaria/lotes";
import { hoyEnChetumal } from "@/lib/fechasChetumal";
import { desactivarCuenta, procesarCierresDesactivacion } from "@/lib/cuentas/desactivacion";
import { enviarCorreosAlTerminar, enviarCorreosEnCola } from "./envioAlMomento";

const PREFIJO = "kan29-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const delPrefijo = () => mocks.sendEmail.mock.calls.map(([envio]) => envio.to as string).filter((to) => to.includes(PREFIJO));

async function correrLoPendiente() {
    const tareas = runtime.pendientes.splice(0);
    await Promise.all(tareas.map((tarea) => tarea()));
}

describe.skipIf(!runtime.url)("correos al momento en PostgreSQL (RN-NOT-01)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    let secuencia = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudiante() {
        secuencia += 1;
        const nombre = `est${secuencia}`;
        return db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula: String(9929000000 + secuencia),
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
    }

    async function crearEmpresa() {
        secuencia += 1;
        return db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: "Acme Prueba", nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: "APROBADA",
            } },
        }, include: { empresa: true } });
    }

    async function encolar(destino: string, clave: string) {
        return db().outboxEvento.create({ data: {
            tipo: "ESTADO_CUENTA", postulacionId: null, destinatarioEmail: destino, asunto: "Asunto", titulo: "Título",
            mensaje: "Mensaje", enlace: "/inicio", enlaceTexto: "Abrir", tipoColor: "INFO",
            claveDeduplicacion: `${PREFIJO}:${clave}`, notBefore: new Date(Date.now() - 1000), estado: "PENDIENTE",
        } });
    }

    beforeEach(async () => {
        await limpiar();
        runtime.pendientes.splice(0);
        mocks.sendEmail.mockReset();
        mocks.sendEmail.mockResolvedValue({ success: true, id: "req-prueba" });
        vi.stubEnv("ZEPTOMAIL_TOKEN", "clave-de-prueba");
        vi.spyOn(console, "error").mockImplementation(() => {});
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad Tecnológica de Chetumal", siglas: "UTCH", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-29" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-29" } });
        carreraId = carrera.id;
    });
    afterEach(() => {
        vi.unstubAllEnvs();
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-NOT-01 al cerrar una vacante con 30 candidatos, los 30 correos salen después de responder, no un lote de 25", async () => {
        const empresa = await crearEmpresa();
        const vacante = await db().vacante.create({ data: {
            empresaId: empresa.empresa!.id, titulo: "Soporte técnico", descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
        } });
        const candidatos: string[] = [];
        for (let i = 0; i < 30; i++) {
            const estudiante = await crearEstudiante();
            candidatos.push(estudiante.correo);
            await db().postulacion.create({ data: {
                estudianteId: estudiante.estudiante!.id, vacanteId: vacante.id, estatus: "ENVIADA", editableHasta: new Date(Date.now() - 600_000),
            } });
        }

        await runtime.actores.run(empresa.id, () => cerrarVacanteAction(vacante.id));

        // Antes de responder, todo está en la cola y nada salió
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: { in: candidatos }, estado: "PENDIENTE" } })).toBe(30);
        expect(mocks.sendEmail).not.toHaveBeenCalled();
        expect(runtime.pendientes.length).toBeGreaterThan(0);

        await correrLoPendiente();

        expect(await db().outboxEvento.count({ where: { destinatarioEmail: { in: candidatos }, estado: "ENVIADO" } })).toBe(30);
        expect(delPrefijo().sort()).toEqual([...candidatos].sort());
    });

    it("RN-NOT-01 un correo que falla queda en la cola con su error y la tarea diaria lo reenvía", async () => {
        const evento = await encolar(correo("falla"), "falla");
        mocks.sendEmail.mockResolvedValueOnce({ success: false, error: "ZeptoMail respondió 401: sin detalle" });

        await enviarCorreosEnCola();
        const fallido = await db().outboxEvento.findUniqueOrThrow({ where: { id: evento.id } });
        expect(fallido).toMatchObject({ estado: "PENDIENTE", intentos: 1, ultimoError: "ZeptoMail respondió 401: sin detalle" });
        expect(fallido.notBefore.getTime()).toBeGreaterThan(Date.now());

        // El envío al momento no lo reintenta, ni pasada la espera (así una falla de minutos no agota sus 4 intentos);
        // la tarea diaria sí
        await db().outboxEvento.update({ where: { id: evento.id }, data: { notBefore: new Date(Date.now() - 1000) } });
        await enviarCorreosEnCola();
        expect(delPrefijo()).toHaveLength(1);
        expect(await db().outboxEvento.findUniqueOrThrow({ where: { id: evento.id } })).toMatchObject({ estado: "PENDIENTE", intentos: 1 });
        await reintentarCorreos({ hoy: hoyEnChetumal(), presupuesto: crearPresupuesto(Date.now() + 20_000) });
        expect(await db().outboxEvento.findUniqueOrThrow({ where: { id: evento.id } })).toMatchObject({ estado: "ENVIADO", ultimoError: null });
        expect(delPrefijo()).toHaveLength(2);
    });

    it("RN-NOT-01 la clave antiduplicados es la misma en cada reintento del mismo correo", async () => {
        await encolar(correo("clave"), "clave");
        mocks.sendEmail.mockResolvedValueOnce({ success: false, error: "caído" });
        await enviarCorreosEnCola();
        await db().outboxEvento.updateMany({ where: { claveDeduplicacion: `${PREFIJO}:clave` }, data: { notBefore: new Date(Date.now() - 1000) } });
        await reintentarCorreos({ hoy: hoyEnChetumal(), presupuesto: crearPresupuesto(Date.now() + 20_000) });
        const claves = mocks.sendEmail.mock.calls.filter(([envio]) => envio.to === correo("clave")).map(([envio]) => envio.idempotencyKey);
        expect(claves).toHaveLength(2);
        expect(claves[0]).toBe(claves[1]);
    });

    it("RN-NOT-01 desactivar una empresa: los correos de sus cierres por lotes salen al terminar, sin un after() anidado", async () => {
        const admin = await db().user.create({ data: {
            correo: correo("admin"), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            admin: { create: { nombre: "Admin", apellidoPaterno: "Prueba", esSuperAdmin: true } },
        } });
        const empresa = await crearEmpresa();
        const vacante = await db().vacante.create({ data: {
            empresaId: empresa.empresa!.id, titulo: "Soporte técnico", descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
        } });
        const candidatos: string[] = [];
        for (let i = 0; i < 3; i++) {
            const estudiante = await crearEstudiante();
            candidatos.push(estudiante.correo);
            await db().postulacion.create({ data: {
                estudianteId: estudiante.estudiante!.id, vacanteId: vacante.id, estatus: "EN_REVISION", editableHasta: new Date(Date.now() - 600_000),
            } });
        }

        const { trabajosCierre } = await desactivarCuenta(admin.id, empresa.id, `Prueba ${PREFIJO}`);
        expect(trabajosCierre.length).toBeGreaterThan(0);
        runtime.pendientes.splice(0);

        await enviarCorreosAlTerminar(() => procesarCierresDesactivacion(trabajosCierre));

        // Ningún after() nuevo: se mandaron al terminar, ya confirmados
        expect(runtime.pendientes).toHaveLength(0);
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: { in: candidatos }, estado: "ENVIADO" } })).toBe(3);
        expect(delPrefijo().filter((to) => candidatos.includes(to)).sort()).toEqual([...candidatos].sort());
    });

    it("HZ-96 deshacerRegistroSinCodigo borra el registro recién creado y libera el correo y la matrícula; si cambió, no", async () => {
        const vence = new Date(Date.now() + 15 * 60_000);
        const pendiente = await db().user.create({ data: {
            correo: correo("pendiente"), password_hash: "solo-prueba", rol: "ESTUDIANTE", otpCode: "123456", otpExpiresAt: vence,
            estudiante: { create: {
                universidadId, carreraId, nombre: "Pendiente", apellidoPaterno: "Prueba", matricula: "9929999999",
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        } });
        expect(await deshacerRegistroSinCodigo(pendiente.id, new Date(vence.getTime() + 1))).toBe(false);
        expect(await db().user.count({ where: { id: pendiente.id } })).toBe(1);

        expect(await deshacerRegistroSinCodigo(pendiente.id, vence)).toBe(true);
        expect(await db().user.count({ where: { id: pendiente.id } })).toBe(0);
        expect(await db().estudiante.count({ where: { matricula: "9929999999" } })).toBe(0);

        const activa = await crearEstudiante();
        expect(await deshacerRegistroSinCodigo(activa.id, vence)).toBe(false);
        expect(await db().user.count({ where: { id: activa.id } })).toBe(1);
    });

    it("HZ-96 si el código no sale, el estudiante y la empresa pueden registrarse de nuevo al momento con el mismo correo", async () => {
        mocks.sendEmail.mockResolvedValue({ success: false, error: "ZeptoMail respondió 500: caído" });
        const estudiante = {
            correo: correo("nuevo"), password: "Segura123", confirmPassword: "Segura123", nombre: "ana", apellidoPaterno: "pérez",
            matricula: "9929888888", matriculaConfirmacion: "9929888888", estatus_academico: "ACTIVO", periodo_academico: "3",
            carreraId: String(carreraId), aceptaTerminos: true,
        };
        expect(await registrarEstudiante(estudiante as never)).toEqual({ success: false, error: NO_SE_ENVIO_CODIGO });
        expect(await db().user.count({ where: { correo: estudiante.correo } })).toBe(0);
        expect(await db().estudiante.count({ where: { matricula: "9929888888" } })).toBe(0);

        const empresa = {
            correo: correo("negocio"), password: "Segura123", confirmPassword: "Segura123", nombre_comercial: "Tacos Prueba",
            rfc: "KAN290101AAA", nombre: "luis", apellidoPaterno: "can", cargo_contacto: "dueño", aceptaTerminos: true,
            aceptaNotificacionesEmpleo: true,
        };
        expect(await registrarEmpresa(empresa as never)).toEqual({ success: false, error: NO_SE_ENVIO_CODIGO });
        expect(await db().empresa.count({ where: { rfc: "KAN290101AAA" } })).toBe(0);

        // Con el envío de vuelta, el mismo correo y el mismo RFC se registran
        mocks.sendEmail.mockResolvedValue({ success: true, id: "req-prueba" });
        expect(await registrarEstudiante(estudiante as never)).toMatchObject({ success: true });
        expect(await registrarEmpresa(empresa as never)).toMatchObject({ success: true });
        expect(await db().user.count({ where: { correo: { in: [estudiante.correo, empresa.correo] }, estadoCuenta: "PENDIENTE" } })).toBe(2);
    });
});
