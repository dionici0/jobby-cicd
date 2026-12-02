// @vitest-environment node
// Prueba contra PostgreSQL de verdad: el límite del CV con IA debe aguantar peticiones en paralelo (RN-GEN-02), e importar
// un CV no debe dejar al estudiante sin biografía ni habilidades (DEC-039, HZ-77). Solo corre con JOBY_TEST_DATABASE_URL
// apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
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
    url.searchParams.set("connection_limit", "20");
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
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { consultarUsoIa, liberarUsoIa, reservarUsoIa } from "./usoIa";
import { POST as importarIa } from "@/app/api/perfil/importar-ia/route";

const PREFIJO = "kan48-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;

describe.skipIf(!runtime.url)("CV con IA en PostgreSQL (RN-GEN-02, HZ-77)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;

    async function limpiar() {
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudiante(nombre = "ana", matricula = "9948000001") {
        const usuario = await db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre: "Ana", apellidoPaterno: "Prueba", matricula,
                tipos_contrato: [], bio: "Mi biografía", habilidades: ["React", "SQL"], idiomas: ["Inglés B1"],
            } },
        }, include: { estudiante: true } });
        return { usuarioId: usuario.id, estudianteId: usuario.estudiante!.id };
    }

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN48" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-48", siglas: "UTCH-KAN48", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-48" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-48" } });
        carreraId = carrera.id;
    });

    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-GEN-02 8 análisis en paralelo dejan pasar exactamente 3 y los demás ven la renovación", async () => {
        const { usuarioId } = await crearEstudiante();
        const ahora = new Date("2026-11-23T18:00:00Z");
        const reservas = await Promise.all(Array.from({ length: 8 }, () => reservarUsoIa(usuarioId, "CV_PDF_PARSE", ahora)));
        expect(reservas.filter((r) => r.ok)).toHaveLength(3);
        expect(reservas.filter((r) => !r.ok)).toEqual(Array(5).fill({ ok: false, renuevaEl: "2026-12-01" }));
        expect(reservas.filter((r) => r.ok).map((r) => r.ok && r.restantes).sort()).toEqual([0, 1, 2]);
        expect(await consultarUsoIa(usuarioId, "CV_PDF_PARSE", ahora)).toEqual({ limite: 3, usados: 3, restantes: 0, renuevaEl: "2026-12-01" });
    });

    it("RN-GEN-02 lo del mes anterior no cuenta, liberar devuelve el uso y el asistente se cuenta aparte", async () => {
        const { usuarioId } = await crearEstudiante();
        await db().aIUsageLog.createMany({ data: Array.from({ length: 3 }, () => ({
            usuarioId, action: "CV_PDF_PARSE", modelUsed: "MiniMax-M3", createdAt: new Date("2026-10-31T23:00:00Z"),
        })) });
        const ahora = new Date("2026-11-23T18:00:00Z");
        expect((await consultarUsoIa(usuarioId, "CV_PDF_PARSE", ahora)).usados).toBe(0);

        const primera = await reservarUsoIa(usuarioId, "CV_PDF_PARSE", ahora);
        expect(primera).toMatchObject({ ok: true, restantes: 2 });
        if (primera.ok) await liberarUsoIa(primera.id);
        expect((await consultarUsoIa(usuarioId, "CV_PDF_PARSE", ahora)).usados).toBe(0);

        const asistente = await Promise.all(Array.from({ length: 6 }, () => reservarUsoIa(usuarioId, "CV_ASSISTANT", ahora)));
        expect(asistente.filter((r) => r.ok)).toHaveLength(4);
        expect((await consultarUsoIa(usuarioId, "CV_PDF_PARSE", ahora)).usados).toBe(0);
    });

    it("DEC-039 HZ-77 importar sin biografía ni habilidades las conserva, reemplaza las declaradas con su publicación y no toca las acreditadas ni en revisión", async () => {
        const { usuarioId, estudianteId } = await crearEstudiante();
        const perfil = await db().perfilComunidad.create({ data: { estudianteId } });
        const base = { estudianteId, perfilId: perfil.id, tipo: "EMPLEO_FORMAL" as const, fechaInicio: new Date("2024-01-01"), habilidades: [] };
        const vieja = await db().experienciaEstudiante.create({ data: { ...base, puestoFuncion: "Declarada vieja" } });
        await db().publicacion.create({ data: { autorPerfilId: perfil.id, contenido: "Mi experiencia vieja", experienciaId: vieja.id } });
        await db().experienciaEstudiante.create({ data: { ...base, puestoFuncion: "Acreditada", estatusConfirmacion: "CONFIRMADA_EMPRESA" } });
        await db().experienciaEstudiante.create({ data: { ...base, puestoFuncion: "En revisión", estatusConfirmacion: "SOLICITADA_EMPRESA" } });
        await db().educacionExtra.create({ data: { estudianteId, titulo: "Curso viejo", institucion: "Platzi" } });

        // Con el chat y la comunidad apagados, como en producción (RN-GEN-01), importar sigue creando lo que necesita
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        const respuesta = await runtime.actores.run(usuarioId, () => importarIa(new Request("http://localhost/api/perfil/importar-ia", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({
                resumen: "", habilidades: [], idiomas: ["Inglés B2"],
                experiencias: [{ empresa: "Acme", puesto: "Practicante", logros: ["Hice A"], fechaInicio: "2025-05-01", fechaFin: null }],
                educacion: [],
            }),
        })));

        expect(respuesta.status).toBe(200);
        expect(await respuesta.json()).toMatchObject({ conservadas: ["biografia", "habilidades", "educacion"] });
        const estudiante = await db().estudiante.findUniqueOrThrow({ where: { id: estudianteId } });
        expect(estudiante).toMatchObject({ bio: "Mi biografía", habilidades: ["React", "SQL"], idiomas: ["Inglés B2"] });
        const experiencias = await db().experienciaEstudiante.findMany({ where: { estudianteId }, orderBy: { id: "asc" } });
        expect(experiencias.map((e) => e.puestoFuncion)).toEqual(["Acreditada", "En revisión", "Practicante"]);
        // Su publicación del muro se borra con ella, como al eliminarla a mano
        expect(await db().publicacion.count({ where: { autorPerfilId: perfil.id } })).toBe(0);
        expect(await db().educacionExtra.count({ where: { estudianteId } })).toBe(1);
        expect(await db().aIUsageLog.count({ where: { usuarioId } })).toBe(0);
        vi.unstubAllEnvs();
    });

    it("HZ-77 una empresa no puede importar en un perfil", async () => {
        const empresa = await db().user.create({ data: {
            correo: correo("empresa"), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
        } });
        const respuesta = await runtime.actores.run(empresa.id, () => importarIa(new Request("http://localhost/api/perfil/importar-ia", {
            method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resumen: "x" }),
        })));
        expect(respuesta.status).toBe(403);
    });
});
