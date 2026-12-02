// @vitest-environment node
// Desactivar una cuenta contra PostgreSQL de verdad (RN-CTA-11, RN-CTA-10): bloqueos, cascadas y el cierre
// por lotes de una empresa. Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = vi.hoisted(() => {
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

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined })), headers: vi.fn(async () => ({ get: () => null })) }));

import { desactivarCuenta, procesarCierresDesactivacion, reactivarCuenta } from "./desactivacion";
import { liberarPlazasPorSuspensionEstudiante } from "@/lib/postulaciones/cascadasCuenta";
import { signSessionToken, verifySessionToken } from "@/lib/session";

const PREFIJO = "kan45-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;

describe.skipIf(!runtime.url)("desactivar cuentas en PostgreSQL (RN-CTA-11)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudiante(nombre: string, matricula: string) {
        return db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula,
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
    }

    async function crearEmpresaConVacante() {
        const usuario = await db().user.create({ data: {
            correo: correo("empresa"), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: "Acme Prueba", nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: "APROBADA",
            } },
        }, include: { empresa: true } });
        const vacante = await db().vacante.create({ data: {
            empresaId: usuario.empresa!.id, titulo: "Soporte técnico", descripcion: "Prueba", tipo_contrato: "ESTADIA",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
        } });
        return { usuario, vacante };
    }

    async function crearAdmin() {
        return db().user.create({ data: {
            correo: correo("admin"), password_hash: "solo-prueba", rol: "ADMIN", estadoCuenta: "ACTIVA" as const,
            admin: { create: { nombre: "Admin", apellidoPaterno: "Prueba", esSuperAdmin: false } },
        } });
    }

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN45" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-45", siglas: "UTCH-KAN45", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-45" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-45" } });
        carreraId = carrera.id;
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-CTA-11 RN-CTA-10 desactivar a un estudiante cancela lo que tenía en proceso y corta sus sesiones", async () => {
        const admin = await crearAdmin();
        const { vacante } = await crearEmpresaConVacante();
        const ana = await crearEstudiante("ana", "9900000001");
        const postulacion = await db().postulacion.create({ data: { estudianteId: ana.estudiante!.id, vacanteId: vacante.id, estatus: "EN_REVISION" } });
        const token = await signSessionToken(ana.id);

        await desactivarCuenta(admin.id, ana.id, "Matrícula usurpada");

        const cuenta = await db().user.findUniqueOrThrow({ where: { id: ana.id } });
        expect(cuenta).toMatchObject({ estadoCuenta: "DESACTIVADA" as const, estadoCuentaMotivo: "Matrícula usurpada", estadoCuentaPorId: admin.id, sesionVersion: 1 });
        const datos = await verifySessionToken(token);
        expect(datos?.sv).toBe(0);
        expect(datos?.sv).not.toBe(cuenta.sesionVersion);
        expect(await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } }))
            .toMatchObject({ estatus: "CANCELADA", motivoResolucion: "CUENTA_DESACTIVADA" });
        expect(await db().outboxEvento.count({ where: { destinatarioEmail: ana.correo, tipo: "ESTADO_CUENTA" } })).toBe(1);

        await reactivarCuenta(admin.id, ana.id, "");
        expect((await db().user.findUniqueOrThrow({ where: { id: ana.id } })).estadoCuenta).toBe("ACTIVA");
        // Lo cancelado sigue cancelado
        expect((await db().postulacion.findUniqueOrThrow({ where: { id: postulacion.id } })).estatus).toBe("CANCELADA");
    });

    it("RN-CTA-11 desactivar a una empresa cierra sus vacantes y responde a sus candidatos con el mensaje neutro", async () => {
        const admin = await crearAdmin();
        const { usuario, vacante } = await crearEmpresaConVacante();
        const estudiantes = await Promise.all([crearEstudiante("beto", "9900000002"), crearEstudiante("carla", "9900000003")]);
        const hace10Min = new Date(Date.now() - 10 * 60_000);
        await db().postulacion.createMany({ data: estudiantes.map((e) => ({
            estudianteId: e.estudiante!.id, vacanteId: vacante.id, estatus: "ENVIADA" as const, editableHasta: hace10Min,
        })) });

        const { trabajosCierre } = await desactivarCuenta(admin.id, usuario.id, "Empresa fraudulenta");
        expect(trabajosCierre).toHaveLength(1);
        expect(await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } }))
            .toMatchObject({ estatus: "CERRADA", causaConclusion: "EMPRESA_DESACTIVADA" });

        await procesarCierresDesactivacion(trabajosCierre);
        const postulaciones = await db().postulacion.findMany({ where: { vacanteId: vacante.id } });
        expect(postulaciones.map((p) => p.estatus)).toEqual(["RECHAZADA", "RECHAZADA"]);
        const evento = await db().postulacionEvento.findFirstOrThrow({ where: { postulacionId: postulaciones[0].id, tipo: "RECHAZADA" } });
        expect(evento).toMatchObject({
            actorRol: "ADMIN", actorId: null,
            mensajePublico: "Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.",
        });
        expect((await db().trabajoCierre.findUniqueOrThrow({ where: { id: trabajosCierre[0] } })).estado).toBe("COMPLETADO");
    });

    it("RN-CTA-11 la vacante de una empresa desactivada no se reabre cuando un seleccionado se da de baja", async () => {
        const admin = await crearAdmin();
        const { usuario, vacante } = await crearEmpresaConVacante();
        const eva = await crearEstudiante("eva", "9900000005");
        const ahora = new Date();
        await db().vacante.update({ where: { id: vacante.id }, data: {
            estatus: "CERRADA", causaConclusion: "CUPO_CUBIERTO", procesoConcluidoAt: ahora, cerrada_en: ahora, numPosiciones: 1,
        } });
        const postulacion = await db().postulacion.create({ data: { estudianteId: eva.estudiante!.id, vacanteId: vacante.id, estatus: "ACEPTADA" } });
        await db().asignacionPlaza.create({ data: {
            vacanteId: vacante.id, postulacionId: postulacion.id, estatus: "CONFIRMADA", expiraAt: ahora,
        } });

        await desactivarCuenta(admin.id, usuario.id, "Empresa fraudulenta");
        // La baja de Eva libera su plaza; antes eso reabría la vacante aunque la empresa ya no estuviera en Joby
        await db().$transaction((tx) => liberarPlazasPorSuspensionEstudiante(tx, eva.estudiante!.id, new Date()));

        expect(await db().vacante.findUniqueOrThrow({ where: { id: vacante.id } }))
            .toMatchObject({ estatus: "CERRADA", causaConclusion: "CUPO_CUBIERTO" });
    });

    it("RN-CTA-11 no se desactiva dos veces ni una cuenta de admin", async () => {
        const admin = await crearAdmin();
        const ana = await crearEstudiante("dora", "9900000004");
        await desactivarCuenta(admin.id, ana.id, "Motivo");
        await expect(desactivarCuenta(admin.id, ana.id, "Otra vez")).rejects.toThrow("Esta cuenta ya está desactivada.");
        await expect(desactivarCuenta(admin.id, admin.id, "Motivo")).rejects.toThrow("Solo se desactivan cuentas de estudiantes y empresas.");
    });
});
