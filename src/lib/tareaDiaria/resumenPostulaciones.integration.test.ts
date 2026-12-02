// @vitest-environment node
// Postulaciones nuevas contra PostgreSQL de verdad (RN-NOT-02, RN-NOT-03, RN-NOT-08, DEC-053, DEC-068, KAN-43): la
// campana de la empresa cuenta las que siguen sin abrir al terminar su gracia y el resumen diario cuenta cada una una
// sola vez, sin mover `Empresa.updatedAt`. Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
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

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});

import { contarPostulacionesSinAbrir } from "@/lib/notificaciones/postulacionesNuevas";
import { enviarResumenesDePostulaciones } from "./resumenPostulaciones";

const PREFIJO = "kan43-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const presupuesto = { agotado: () => false };
const MINUTO = 60_000;

describe.skipIf(!runtime.url)("postulaciones nuevas en PostgreSQL (RN-NOT-02, RN-NOT-03)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    let secuencia = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEmpresa(estatus: "APROBADA" | "SUSPENDIDA" | "PENDIENTE" = "APROBADA", resumenPostulacionesHasta: Date | null = null) {
        secuencia += 1;
        const cuenta = await db().user.create({ data: {
            correo: correo(`empresa${secuencia}`), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: `Hotel ${secuencia}`, nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                fotos_empresa: [], estatus_verificacion: estatus, primeraAprobacionAt: new Date("2026-01-01T00:00:00Z"),
                resumenPostulacionesHasta,
            } },
        }, include: { empresa: true } });
        return { ...cuenta.empresa!, correo: cuenta.correo };
    }

    async function crearVacante(empresaId: number, titulo: string) {
        return db().vacante.create({ data: {
            empresaId, titulo, descripcion: "Prueba", tipo_contrato: "ESTADIA", modalidad: "PRESENCIAL",
            habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
        } });
    }

    async function postular(vacanteId: number, editableHasta: Date, estatus: "ENVIADA" | "VISTA" | "CANCELADA" = "ENVIADA") {
        secuencia += 1;
        const nombre = `est${secuencia}`;
        const estudiante = await db().user.create({ data: {
            correo: correo(nombre), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula: String(9943000000 + secuencia),
                tipos_contrato: [], habilidades: [], idiomas: [],
            } },
        }, include: { estudiante: true } });
        return db().postulacion.create({ data: { estudianteId: estudiante.estudiante!.id, vacanteId, estatus, editableHasta } });
    }

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN43" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-43", siglas: "UTCH-KAN43", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-43" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-43" } });
        carreraId = carrera.id;
    });
    afterAll(async () => {
        await limpiar();
        await db().$disconnect();
    });

    it("RN-NOT-02 la campana cuenta una postulación al terminar su gracia y la deja de contar al abrirla; la cancelada nunca (DEC-068)", async () => {
        const empresa = await crearEmpresa();
        const vacante = await crearVacante(empresa.id, "Recepcionista");
        const ahora = new Date();
        const lista = await postular(vacante.id, new Date(ahora.getTime() - MINUTO));
        await postular(vacante.id, new Date(ahora.getTime() + 4 * MINUTO)); // todavía en su gracia
        await postular(vacante.id, new Date(ahora.getTime() - MINUTO), "CANCELADA");
        await postular(vacante.id, new Date(ahora.getTime() - MINUTO), "VISTA");

        expect(await contarPostulacionesSinAbrir(empresa.id, ahora)).toMatchObject({
            total: 1, totalVacantes: 1, vacantes: [{ titulo: "Recepcionista", total: 1 }],
        });
        // Al terminar la gracia de la segunda, la cuenta
        expect((await contarPostulacionesSinAbrir(empresa.id, new Date(ahora.getTime() + 5 * MINUTO))).total).toBe(2);

        // La empresa abre el expediente: pasa a «Vista» y ya no cuenta
        await db().postulacion.update({ where: { id: lista.id }, data: { estatus: "VISTA", primeraVistaAt: new Date() } });
        expect((await contarPostulacionesSinAbrir(empresa.id, ahora)).total).toBe(0);
    });

    it("RN-NOT-03 el resumen cuenta cada postulación una sola vez, solo si hubo, y no mueve updatedAt (PM, 2026-11-22)", async () => {
        const marca = new Date(Date.now() - 24 * 60 * MINUTO);
        const empresa = await crearEmpresa("APROBADA", marca);
        const suspendida = await crearEmpresa("SUSPENDIDA", marca);
        const vacante = await crearVacante(empresa.id, "Chef");
        const otra = await crearVacante(empresa.id, "Mesero");
        await postular(vacante.id, new Date(marca.getTime() - MINUTO)); // ya salió en el resumen anterior
        await postular(vacante.id, new Date(marca.getTime() + MINUTO));
        await postular(vacante.id, new Date(marca.getTime() + 2 * MINUTO));
        await postular(otra.id, new Date(marca.getTime() + 3 * MINUTO));
        await postular(otra.id, new Date(marca.getTime() + 4 * MINUTO), "VISTA"); // ya la abrió
        await postular((await crearVacante(suspendida.id, "Cocinero")).id, new Date(marca.getTime() + MINUTO));

        const corte = new Date();
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-23", presupuesto }, corte)).toMatchObject({ procesados: 1, fallidos: 0 });

        const correos = await db().outboxEvento.findMany({ where: { tipo: "RESUMEN_POSTULACIONES", destinatarioEmail: { contains: PREFIJO } } });
        expect(correos).toHaveLength(1);
        expect(correos[0]).toMatchObject({
            destinatarioEmail: empresa.correo, asunto: "Tienes 3 postulaciones nuevas en Joby",
            claveDeduplicacion: `resumen-postulaciones:${empresa.id}:2026-11-23`,
        });
        expect(correos[0].mensaje).toContain("• «Chef»: 2\n• «Mesero»: 1");

        const despues = await db().empresa.findUniqueOrThrow({ where: { id: empresa.id } });
        expect(despues.resumenPostulacionesHasta?.getTime()).toBe(corte.getTime());
        // La marca se mueve sin cambiar `updatedAt`, que usan las revisiones de concurrencia y el panel
        expect(despues.updatedAt.getTime()).toBe(empresa.updatedAt.getTime());
        // A la suspendida no le llega y su marca no se mueve
        expect((await db().empresa.findUniqueOrThrow({ where: { id: suspendida.id } })).resumenPostulacionesHasta?.getTime()).toBe(marca.getTime());

        // Al día siguiente, sin postulaciones nuevas, no llega nada
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-24", presupuesto }, new Date())).toMatchObject({ procesados: 0 });
        expect(await db().outboxEvento.count({ where: { tipo: "RESUMEN_POSTULACIONES", destinatarioEmail: { contains: PREFIJO } } })).toBe(1);
    });

    it("RN-NOT-03 una segunda corrida del mismo día no manda otro resumen ni mueve la marca; lo nuevo sale al día siguiente", async () => {
        const marca = new Date(Date.now() - 24 * 60 * MINUTO);
        const empresa = await crearEmpresa("APROBADA", marca);
        const vacante = await crearVacante(empresa.id, "Chef");
        await postular(vacante.id, new Date(marca.getTime() + MINUTO));
        const primera = new Date(Date.now() - 10 * MINUTO);
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-23", presupuesto }, primera)).toMatchObject({ procesados: 1 });

        // Entre las dos corridas del mismo día llega otra
        await postular(vacante.id, new Date(Date.now() - 5 * MINUTO));
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-23", presupuesto }, new Date())).toMatchObject({ procesados: 0, omitidos: 1 });
        expect((await db().empresa.findUniqueOrThrow({ where: { id: empresa.id } })).resumenPostulacionesHasta?.getTime()).toBe(primera.getTime());

        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-24", presupuesto }, new Date())).toMatchObject({ procesados: 1 });
        const correos = await db().outboxEvento.findMany({ where: { tipo: "RESUMEN_POSTULACIONES", destinatarioEmail: empresa.correo }, orderBy: { id: "asc" } });
        expect(correos.map((c) => c.asunto)).toEqual(["Tienes 1 postulación nueva en Joby", "Tienes 1 postulación nueva en Joby"]);
    });

    it("RN-NOT-02 RN-NOT-03 una empresa en revisión tras sus correcciones no ve ni recibe postulaciones nuevas hasta que vuelve a poder abrirlas", async () => {
        const marca = new Date(Date.now() - 24 * 60 * MINUTO);
        const empresa = await crearEmpresa("PENDIENTE", marca);
        await postular((await crearVacante(empresa.id, "Chef")).id, new Date(marca.getTime() + MINUTO));
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-23", presupuesto }, new Date())).toMatchObject({ procesados: 0 });
        expect((await db().empresa.findUniqueOrThrow({ where: { id: empresa.id } })).resumenPostulacionesHasta?.getTime()).toBe(marca.getTime());

        // La aprueban otra vez: la postulación que sigue sin abrir sale en el siguiente resumen
        await db().empresa.update({ where: { id: empresa.id }, data: { estatus_verificacion: "APROBADA" } });
        expect(await enviarResumenesDePostulaciones({ hoy: "2026-11-24", presupuesto }, new Date())).toMatchObject({ procesados: 1 });
    });
});
