// @vitest-environment node
// Lo que puede hacer una empresa según su estado, contra PostgreSQL de verdad (RN-EMP-07, RN-EMP-08, RN-EMP-09,
// RN-POS-06, RN-ADM-04): pedir cambios pausa sus vacantes, en correcciones decide sin seleccionar y a los 30 días de
// suspensión la tarea diaria cierra sus postulaciones. Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de
// prueba local (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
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
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })), headers: vi.fn(async () => ({ get: () => null })) }));

import { enviarCambioDesdeAprobada, reactivarEmpresa, suspenderEmpresa } from "@/actions/adminEmpresas";
import { cambiarEstatusPostulacionAction } from "@/actions/postulaciones";
import { cerrarVacanteAction } from "@/actions/vacantes";
import { cerrarVacantesDeSuspendidas } from "@/lib/tareaDiaria/suspensionesVencidas";
import { MENSAJE_VACANTE_CERRADA } from "@/lib/postulaciones/cierreVacante";
import { fechaEnChetumal, sumarDias } from "@/lib/fechasChetumal";

const PREFIJO = "kan37-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const presupuesto = { agotado: () => false };

describe.skipIf(!runtime.url)("estados de la empresa en PostgreSQL (RN-EMP-07, RN-EMP-09)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    let secuencia = 0;
    let adminId = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        // El historial apunta al admin sin borrado en cascada
        await db().historialComunicacion.deleteMany({ where: { empresa: { usuario: { correo: { contains: PREFIJO } } } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEmpresa(estatus: "APROBADA" | "REQUIERE_CAMBIOS" | "PENDIENTE", primeraAprobacionAt: Date | null = new Date()) {
        secuencia += 1;
        return db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: `Acme ${secuencia}`, nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: estatus, primeraAprobacionAt,
            } },
        }, include: { empresa: true } });
    }

    async function crearVacante(empresaId: number, estatus: "ABIERTA" | "PAUSADA" | "VENCIDA" | "CERRADA" = "ABIERTA") {
        return db().vacante.create({ data: {
            empresaId, titulo: "Soporte técnico", descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus,
        } });
    }

    async function postular(vacanteId: number, estatus: "ENVIADA" | "VISTA" | "EN_REVISION" | "ACEPTADA" = "ENVIADA") {
        secuencia += 1;
        const nombre = `est${secuencia}`;
        const estudiante = await db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula: String(9937000000 + secuencia),
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
        const postulacion = await db().postulacion.create({ data: {
            estudianteId: estudiante.estudiante!.id, vacanteId, estatus, editableHasta: new Date(Date.now() - 10 * 60_000),
        } });
        return { estudiante, postulacion };
    }

    const comoAdmin = <T,>(accion: () => Promise<T>) => runtime.actores.run(adminId, accion);
    const como = <T,>(usuarioId: number, accion: () => Promise<T>) => runtime.actores.run(usuarioId, accion);

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN37" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-37", siglas: "UTCH-KAN37", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-37" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-37" } });
        carreraId = carrera.id;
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

    it("RN-EMP-08 pedir cambios a una aprobada pausa sus vacantes abiertas en la misma operación; las postulaciones no cambian (DEC-019)", async () => {
        const cuenta = await crearEmpresa("APROBADA");
        const empresaId = cuenta.empresa!.id;
        const abierta = await crearVacante(empresaId, "ABIERTA");
        const vencida = await crearVacante(empresaId, "VENCIDA");
        const { postulacion } = await postular(abierta.id, "EN_REVISION");

        expect(await comoAdmin(() => enviarCambioDesdeAprobada(empresaId, "Actualiza tu razón social"))).toEqual({ success: true });

        expect(await db().empresa.findUniqueOrThrow({ where: { id: empresaId } })).toMatchObject({ estatus_verificacion: "REQUIERE_CAMBIOS" });
        expect((await db().vacante.findUniqueOrThrow({ where: { id: abierta.id } })).estatus).toBe("PAUSADA");
        expect((await db().vacante.findUniqueOrThrow({ where: { id: vencida.id } })).estatus).toBe("VENCIDA");
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).estatus).toBe("EN_REVISION");
    });

    it("RN-POS-06 en correcciones la empresa rechaza y cierra la vacante, pero no selecciona (DEC-019, DEC-033)", async () => {
        const cuenta = await crearEmpresa("REQUIERE_CAMBIOS");
        const vacante = await crearVacante(cuenta.empresa!.id, "PAUSADA");
        const a = await postular(vacante.id, "VISTA");
        const b = await postular(vacante.id, "EN_REVISION");
        const c = await postular(vacante.id, "ENVIADA");

        expect(await como(cuenta.id, () => cambiarEstatusPostulacionAction({ postulacionId: a.postulacion.id, nuevoEstatus: "ACEPTADA", mensajePublico: "Te seleccionamos" })))
            .toEqual({ error: expect.stringContaining("pero no seleccionar") });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: a.postulacion.id } })).estatus).toBe("VISTA");

        expect(await como(cuenta.id, () => cambiarEstatusPostulacionAction({ postulacionId: b.postulacion.id, nuevoEstatus: "RECHAZADA" })))
            .toMatchObject({ success: true });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: b.postulacion.id } })).estatus).toBe("RECHAZADA");

        expect(await como(cuenta.id, () => cerrarVacanteAction(vacante.id))).toMatchObject({ success: true });
        expect((await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } })).estatus).toBe("CERRADA");
        for (const { postulacion } of [a, c]) {
            expect(await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA" });
        }
    });

    it("RN-POS-06 en revisión tras reenviar sus correcciones la empresa no decide nada (DEC-029)", async () => {
        const cuenta = await crearEmpresa("PENDIENTE");
        const vacante = await crearVacante(cuenta.empresa!.id, "PAUSADA");
        const { postulacion } = await postular(vacante.id, "VISTA");

        expect(await como(cuenta.id, () => cambiarEstatusPostulacionAction({ postulacionId: postulacion.id, nuevoEstatus: "RECHAZADA" })))
            .toEqual({ error: "Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos." });
        expect(await como(cuenta.id, () => cerrarVacanteAction(vacante.id))).toMatchObject({ success: false });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).estatus).toBe("VISTA");
    });

    it("RN-EMP-09 RN-ADM-04 a los 30 días de Chetumal la tarea diaria cierra sus vacantes y responde a sus candidatos; el día 29 no (DEC-026)", async () => {
        const cuenta = await crearEmpresa("APROBADA");
        const empresaId = cuenta.empresa!.id;
        const abierta = await crearVacante(empresaId, "ABIERTA");
        const vencida = await crearVacante(empresaId, "VENCIDA");
        const enviada = await postular(abierta.id, "ENVIADA");
        const enRevision = await postular(vencida.id, "EN_REVISION");
        const seleccionada = await postular(abierta.id, "ACEPTADA");

        expect(await comoAdmin(() => suspenderEmpresa(empresaId, `Reporte de fraude ${PREFIJO}`))).toEqual({ success: true });
        const suspendida = await db().empresa.findUniqueOrThrow({ where: { id: empresaId } });
        expect(suspendida.suspendidaAt).toBeInstanceOf(Date);
        expect((await db().vacante.findUniqueOrThrow({ where: { id: abierta.id } })).estatus).toBe("PAUSADA");
        const inicio = fechaEnChetumal(suspendida.suspendidaAt!);

        expect(await cerrarVacantesDeSuspendidas({ hoy: sumarDias(inicio, 29), presupuesto })).toMatchObject({ procesados: 0 });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: enviada.postulacion.id } })).estatus).toBe("ENVIADA");

        // Dos vacantes sin concluir: la que se pausó al suspender y la vencida
        expect(await cerrarVacantesDeSuspendidas({ hoy: sumarDias(inicio, 30), presupuesto })).toMatchObject({ procesados: 2, fallidos: 0 });
        for (const { postulacion, estudiante } of [enviada, enRevision]) {
            expect(await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } }))
                .toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "EMPRESA_SUSPENDIDA" });
            expect(await db().postulacionEvento.findFirst({ where: { postulacionId: postulacion.id, tipo: "RECHAZADA" } }))
                // DEC-050 (KAN-47): el cierre a los 30 días es automático: «Sistema»
                .toMatchObject({ mensajePublico: MENSAJE_VACANTE_CERRADA, actorRol: "SISTEMA", actorId: null, autorMensaje: "JOBY" });
            expect(await db().notificacion.count({ where: { usuarioId: estudiante.id, titulo: "La vacante se cerró" } })).toBe(1);
            const correos = await db().outboxEvento.findMany({ where: { destinatarioEmail: estudiante.correo } });
            expect(correos).toHaveLength(1);
            expect(correos[0].mensaje).not.toContain("fraude");
        }
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: seleccionada.postulacion.id } })).estatus).toBe("ACEPTADA");
        // PM, 2026-11-19: las vacantes se cierran y quedan concluidas; si la escuela levanta la suspensión, siguen cerradas
        for (const { id } of [abierta, vencida]) {
            const cerrada = await db().vacante.findUniqueOrThrow({ where: { id } });
            expect(cerrada).toMatchObject({ estatus: "CERRADA", causaConclusion: "EMPRESA_SUSPENDIDA" });
            expect(cerrada.procesoConcluidoAt).not.toBeNull();
        }

        // Una segunda corrida no vuelve a cerrar ni a avisar
        expect(await cerrarVacantesDeSuspendidas({ hoy: sumarDias(inicio, 31), presupuesto })).toMatchObject({ procesados: 0 });
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: enviada.estudiante.correo } })).toBe(1);

        // Levantarla después del día 30: vuelve a aprobada, pero las cerradas siguen cerradas
        expect(await comoAdmin(() => reactivarEmpresa(empresaId, "Se aclaró el reporte"))).toEqual({ success: true });
        expect(await db().empresa.findUniqueOrThrow({ where: { id: empresaId } })).toMatchObject({ estatus_verificacion: "APROBADA", suspendidaAt: null });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: enviada.postulacion.id } })).estatus).toBe("RECHAZADA");
        expect((await db().vacante.findUniqueOrThrow({ where: { id: abierta.id } })).estatus).toBe("CERRADA");
    });

    it("RN-EMP-10 si la escuela levanta la suspensión antes de los 30 días, todo continúa", async () => {
        const cuenta = await crearEmpresa("APROBADA");
        const empresaId = cuenta.empresa!.id;
        const vacante = await crearVacante(empresaId, "ABIERTA");
        const { postulacion } = await postular(vacante.id, "VISTA");

        expect(await comoAdmin(() => suspenderEmpresa(empresaId, "Revisión"))).toEqual({ success: true });
        const inicio = fechaEnChetumal((await db().empresa.findUniqueOrThrow({ where: { id: empresaId } })).suspendidaAt!);
        expect(await comoAdmin(() => reactivarEmpresa(empresaId, "Se aclaró"))).toEqual({ success: true });

        expect(await cerrarVacantesDeSuspendidas({ hoy: sumarDias(inicio, 45), presupuesto })).toMatchObject({ procesados: 0 });
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).estatus).toBe("VISTA");

        // Una suspensión nueva cuenta su propio plazo desde hoy
        expect(await comoAdmin(() => suspenderEmpresa(empresaId, "Otra vez"))).toEqual({ success: true });
        const nueva = fechaEnChetumal((await db().empresa.findUniqueOrThrow({ where: { id: empresaId } })).suspendidaAt!);
        expect(await cerrarVacantesDeSuspendidas({ hoy: sumarDias(nueva, 29), presupuesto })).toMatchObject({ procesados: 0 });
    });
});
