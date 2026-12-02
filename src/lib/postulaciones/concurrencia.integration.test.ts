// @vitest-environment node
import type { PrismaClient, EstatusPostulacion } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    const { AsyncLocalStorage } = await import("node:async_hooks");
    const { randomUUID } = await vi.importActual<typeof import("node:crypto")>("node:crypto");
    const selected = process.env.JOBY_TEST_DATABASE_URL;
    const runKey = `phase2_${randomUUID().replaceAll("-", "")}`;
    let url: URL | undefined;
    if (selected !== undefined) {
        url = new URL(selected);
        const database = decodeURIComponent(url.pathname.slice(1));
        const loopback = ["127.0.0.1", "localhost", "[::1]"];
        if (!["postgres:", "postgresql:"].includes(url.protocol) || !loopback.includes(url.hostname) ||
            !/^\d+$/.test(url.port) || Number(url.port) === 5432 || Number(url.port) < 1024 ||
            !(database === "joby_test_phase2" ? url.port === "55432" : /^joby_test_[a-zA-Z0-9_]+$/.test(database)) ||
            [...url.searchParams.keys()].some((key) => !["schema", "connection_limit", "application_name"].includes(key)) ||
            (url.searchParams.has("schema") && url.searchParams.get("schema") !== "public")) {
            throw new Error("Unsafe JOBY_TEST_DATABASE_URL: explicit loopback test database/port required.");
        }
        if (process.env.DATABASE_URL) {
            const inherited = new URL(process.env.DATABASE_URL);
            if (loopback.includes(inherited.hostname) && (inherited.port || "5432") === url.port &&
                decodeURIComponent(inherited.pathname) === decodeURIComponent(url.pathname)) {
                throw new Error("JOBY_TEST_DATABASE_URL must not target the inherited DATABASE_URL destination.");
            }
        }
        url.searchParams.set("connection_limit", "10");
        url.searchParams.set("application_name", runKey);
    }
    return {
        url: url?.toString(), runKey,
        actors: new AsyncLocalStorage<number>(),
        client: undefined as PrismaClient | undefined,
        sendEmail: vi.fn<(options: { to: string; type?: string; idempotencyKey?: string }) => Promise<{ success: boolean; id?: string; error?: string }>>(async () => ({ success: true })),
        forcedUUID: undefined as `${string}-${string}-${string}-${string}-${string}` | undefined,
    };
});

vi.mock("node:crypto", async (importOriginal) => {
    const original = await importOriginal<typeof import("node:crypto")>();
    return { ...original, randomUUID: vi.fn(() => runtime.forcedUUID ?? original.randomUUID()) };
});
vi.mock("bcryptjs", async (importOriginal) => {
    const original = await importOriginal<typeof import("bcryptjs")>();
    const compare = vi.fn(async (password: string, hash: string) =>
        password === "PHASE2_TEST_PASSWORD" && hash === "ARTIFICIAL_TEST_ONLY");
    return { ...original, compare, default: { ...original.default, compare } };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    // La suite omitida no construye cliente ni consulta la URL normal de la aplicacion.
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/auth/requireUser", async () => {
    const { prisma } = await import("@/lib/prisma");
    return {
        getUsuarioAutenticado: vi.fn(async (options: { rolesPermitidos?: string[]; exigirVerificado?: boolean } = {}) => {
            const id = runtime.actors.getStore();
            if (!id) return null;
            const user = await prisma.user.findFirst({ where: { id }, include: {
                empresa: true, admin: true, estudiante: { include: {
                    universidad: true, carrera: true, experiencias: true,
                    experienciasAcreditadas: { where: { postulacionId: null } }, proyectos: true, educacion_extra: true,
                } },
            } });
            return user && (user.estadoCuenta === "ACTIVA" ||
                (options.exigirVerificado === false && user.estadoCuenta === "PENDIENTE")) &&
                (!options.rolesPermitidos || options.rolesPermitidos.includes(user.rol)) ? user : null;
        }),
    };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => {
    const userId = runtime.actors.getStore();
    return userId ? { userId } : null;
}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: vi.fn(), delete: vi.fn() })) }));
vi.mock("@/lib/mail", () => ({ sendEmail: runtime.sendEmail }));
vi.mock("@/lib/intentPostulacion", () => ({ limpiarIntencionPostular: vi.fn(async () => {}) }));

import { prisma } from "@/lib/prisma";
import { seleccionarCandidatoService } from "./seleccionarCandidato";
import { ejecutarTransaccionSeleccion } from "./transaccion";
import { cancelarPostulacionAction, reactivarPostulacionAction, postularVacanteAction,
    cambiarEstatusPostulacionAction, marcarPostulacionVistaAction } from "@/actions/postulaciones";
import { editarVacanteAction, cerrarVacanteAction, eliminarVacanteAction } from "@/actions/vacantes";
import { suspenderEmpresa, reactivarEmpresa } from "@/actions/adminEmpresas";
import { suspenderCuentaEstudiante } from "@/actions/perfil/cuenta";
import { procesarLoteCierreVacante } from "@/lib/trabajos/procesarCierreVacante";
import { procesarOutboxEventos } from "@/lib/notificaciones/outboxProcessor";
import { contarPostulacionesSinAbrir } from "@/lib/notificaciones/postulacionesNuevas";
import { obtenerSolicitudesValidacionEmpresaAction } from "@/actions/experiencias/confirmacion";
import { obtenerEstadiasYPostulacionesAceptadasAction } from "@/actions/experiencias/acreditaciones";
import { MENSAJES_PREDETERMINADOS } from "./textosDecision";
import { vacantesEliminables, MOTIVO_HISTORIAL_RELACIONADO } from "@/lib/vacanteEliminacion";
import { MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR, MENSAJE_CONDICIONES_FIJAS } from "@/lib/vacanteCondiciones";

if (!runtime.url) expect(runtime.client).toBeUndefined();

const suite = runtime.url ? describe : describe.skip;
suite("Phase2/Phase3 PostgreSQL real: locks, CAS, worker and outbox", () => {
    const users: number[] = [];
    const vacancies: number[] = [];
    const postIds = new Set<number>();
    const companyEmails: string[] = [];
    const queueIds = new Set<number>();
    let universidadId: number | undefined;
    let carreraId: number | undefined;
    let verified = false;
    let observedRaces = 0;
    const as = <T>(id: number, operation: () => Promise<T>) => runtime.actors.run(id, operation);
    const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const deferred = () => {
        let resolve!: () => void;
        const promise = new Promise<void>((done) => { resolve = done; });
        return { promise, resolve };
    };

    beforeAll(async () => {
        // KAN-29: sin clave de correo, la cola no se procesa
        vi.stubEnv("ZEPTOMAIL_TOKEN", "clave-de-prueba");
        const target = new URL(runtime.url!);
        const [server] = await prisma.$queryRaw<Array<{ database: string; address: string; port: number }>>`
            SELECT current_database() AS database, host(inet_server_addr()) AS address, inet_server_port() AS port
        `;
        expect(server.database).toBe(decodeURIComponent(target.pathname.slice(1)));
        expect(["127.0.0.1", "::1"]).toContain(server.address);
        expect(server.port).toBe(Number(target.port));
        // The production worker chooses the oldest job globally. Refuse to touch somebody else's job.
        expect(await prisma.trabajoCierre.count({ where: { estado: { in: ["PENDIENTE", "EN_PROCESO"] } } })).toBe(0);
        // The processor also claims globally: never admit an unrelated pending email.
        expect(await prisma.outboxEvento.count({ where: { estado: "PENDIENTE" } })).toBe(0);
        // Expiry batches are global, including when a test advances Date past a deadline.
        expect(await prisma.asignacionPlaza.count({ where: { estatus: "RESERVADA" } })).toBe(0);
        verified = true;
        vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Real network forbidden in PostgreSQL integration tests."); }));
        universidadId = (await prisma.universidad.create({ data: { nombre: runtime.runKey, siglas: "TEST", tipo_periodo: "SEMESTRE" } })).id;
        carreraId = (await prisma.carrera.create({ data: { nombre: runtime.runKey } })).id;
    });

    async function cleanup() {
        if (!verified) return;
        const posts = await prisma.postulacion.findMany({ where: { vacanteId: { in: vacancies } }, select: { id: true } });
        for (const post of posts) postIds.add(post.id);
        const ids = [...postIds];
        const companyQueue = {
            postulacionId: null, tipo: "ESTATUS_EMPRESA",
            claveDeduplicacion: { startsWith: "estatus-empresa:" },
            destinatarioEmail: { in: companyEmails, startsWith: `${runtime.runKey}_` },
        };
        await prisma.outboxEvento.deleteMany({ where: { postulacionId: { in: ids } } });
        await prisma.outboxEvento.deleteMany({ where: companyQueue });
        await prisma.outboxEvento.deleteMany({ where: { id: { in: [...queueIds] }, destinatarioEmail: { startsWith: `${runtime.runKey}_` } } });
        // Cualquier otro aviso de esta corrida (p. ej. AVISO_EMPRESA de la baja de un seleccionado)
        await prisma.outboxEvento.deleteMany({ where: { destinatarioEmail: { startsWith: `${runtime.runKey}_` } } });
        const profiles = await prisma.perfilComunidad.findMany({ where: { OR: [
            { empresa: { usuarioId: { in: users } } }, { estudiante: { usuarioId: { in: users } } },
        ] }, select: { id: true } });
        const profileIds = profiles.map((profile) => profile.id);
        await prisma.solicitudContacto.deleteMany({ where: { OR: [
            { postulacionId: { in: ids } }, { vacanteId: { in: vacancies } },
            { emisorPerfilId: { in: profileIds } }, { receptorPerfilId: { in: profileIds } },
        ] } });
        await prisma.vacante.deleteMany({ where: { id: { in: vacancies } } });
        // Empresa communications have an Admin FK without cascade: delete company users first.
        await prisma.user.deleteMany({ where: { id: { in: users }, rol: { not: "ADMIN" } } });
        await prisma.user.deleteMany({ where: { id: { in: users }, rol: "ADMIN" } });
        expect(await prisma.outboxEvento.count({ where: { postulacionId: { in: ids } } })).toBe(0);
        expect(await prisma.outboxEvento.count({ where: companyQueue })).toBe(0);
        expect(await prisma.outboxEvento.count({ where: { id: { in: [...queueIds] } } })).toBe(0);
        expect(await prisma.user.count({ where: { id: { in: users } } })).toBe(0);
        expect(await prisma.vacante.count({ where: { id: { in: vacancies } } })).toBe(0);
        users.length = 0;
        vacancies.length = 0;
        postIds.clear();
        companyEmails.length = 0;
        queueIds.clear();
    }
    afterEach(async () => {
        runtime.forcedUUID = undefined;
        runtime.sendEmail.mockReset();
        runtime.sendEmail.mockResolvedValue({ success: true });
        await cleanup();
    });
    afterAll(async () => {
        try {
            await cleanup();
            if (verified && carreraId) await prisma.carrera.delete({ where: { id: carreraId } });
            if (verified && universidadId) await prisma.universidad.delete({ where: { id: universidadId } });
            console.info(`Phase2 observed contention: ${observedRaces} lock barriers satisfied; real email sends: 0 (mocked).`);
        } finally {
            vi.unstubAllGlobals();
            await runtime.client?.$disconnect();
        }
    });

    async function fixture(capacity = 1, count = 2) {
        const company = await prisma.user.create({ data: {
            correo: `${runtime.runKey}_${users.length}_company@example.test`, password_hash: "ARTIFICIAL_TEST_ONLY", rol: "EMPRESA", verifiedAt: new Date(), estadoCuenta: "ACTIVA",
            empresa: { create: { nombre_comercial: "TestCo", nombre: "Artificial", apellidoPaterno: "Fixture", cargo_contacto: "Test", fotos_empresa: [], estatus_verificacion: "APROBADA" } },
        }, include: { empresa: true } });
        users.push(company.id);
        companyEmails.push(company.correo);
        const vacancy = await prisma.vacante.create({ data: {
            empresaId: company.empresa!.id, titulo: "Phase2 test vacancy", descripcion: "Artificial integration fixture only.",
            tipo_contrato: "ESTADIA", modalidad: "REMOTO", estado: "Quintana Roo", municipio: "Chetumal",
            habilidades_req: ["TypeScript"], idiomas_req: [], numPosiciones: capacity, fecha_limite: new Date(Date.now() + 30 * 86400000),
        } });
        vacancies.push(vacancy.id);
        const students = [];
        const posts = [];
        for (let index = 0; index < count; index++) {
            const student = await prisma.user.create({ data: {
                correo: `${runtime.runKey}_${users.length}_student@example.test`, password_hash: "ARTIFICIAL_TEST_ONLY", rol: "ESTUDIANTE", verifiedAt: new Date(), estadoCuenta: "ACTIVA",
                estudiante: { create: { universidadId: universidadId!, carreraId: carreraId!, nombre: "Artificial", apellidoPaterno: "Student",
                    matricula: `${runtime.runKey}_${users.length}`, habilidades: ["TypeScript"], idiomas: [], tipos_contrato: ["ESTADIA"],
                    // RN-POS-02: lo básico para postular (estado y municipio, biografía, una habilidad y CV)
                    estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Artificial test student",
                    perfil_completado_at: new Date() } },
            }, include: { estudiante: true } });
            // RN-POS-05 (DEC-042): el CV del perfil es un archivo de ArchivoCV
            const cv = await prisma.archivoCV.create({ data: {
                estudianteId: student.estudiante!.id, hash: "0".repeat(64), contenido: new Uint8Array(Buffer.from("%PDF-1.4 artificial")), tamano: 19,
            } });
            await prisma.estudiante.update({ where: { id: student.estudiante!.id }, data: { cvArchivoId: cv.id } });
            users.push(student.id);
            students.push(student);
            posts.push(await prisma.postulacion.create({ data: { estudianteId: student.estudiante!.id, vacanteId: vacancy.id, editableHasta: new Date(Date.now() - 60000) } }));
            postIds.add(posts[index].id);
        }
        return { company, vacancy, students, posts, empresaId: company.empresa!.id };
    }
    type Fixture = Awaited<ReturnType<typeof fixture>>;
    async function adminFixture() {
        const admin = await prisma.user.create({ data: { correo: `${runtime.runKey}_${users.length}_admin@example.test`, password_hash: "ARTIFICIAL_TEST_ONLY", rol: "ADMIN", verifiedAt: new Date(), estadoCuenta: "ACTIVA",
            admin: { create: { nombre: "Artificial", apellidoPaterno: "Admin", esSuperAdmin: true } } } });
        users.push(admin.id);
        return admin;
    }
    // RN-POS-11: al seleccionar, el mensaje es obligatorio
    const select = (f: Fixture, index = 0) => as(f.company.id, () => seleccionarCandidatoService({ postulacionId: f.posts[index].id, versionEsperada: 1, mensajePublico: "Artificial selection message." }));
    const close = (f: Fixture) => as(f.company.id, () => cerrarVacanteAction(f.vacancy.id));
    const decision = (f: Fixture, status: EstatusPostulacion = "RECHAZADA") => as(f.company.id, () => cambiarEstatusPostulacionAction({ postulacionId: f.posts[0].id, nuevoEstatus: status, versionEsperada: 1, mensajePublico: "Artificial integration decision." }));
    async function waitLocks(expected: number) {
        const deadline = performance.now() + 8000;
        while (performance.now() < deadline) {
            const [row] = await prisma.$queryRaw<Array<{ count: number }>>`
                SELECT count(*)::int AS count FROM pg_stat_activity
                WHERE datname = current_database() AND application_name = ${runtime.runKey}
                    AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()
            `;
            if (row.count >= expected) {
                console.info(`Phase2 lock contention observed: ${row.count} >= ${expected} writers.`);
                observedRaces++;
                return;
            }
            await delay(15);
        }
        throw new Error(`Did not observe ${expected} simultaneous PostgreSQL Lock waiters.`);
    }
    async function overlap<T>(empresaId: number, writers: Array<() => Promise<T>>, whileBlocked?: () => Promise<void>, expectedLockWaiters = writers.length) {
        const held = deferred();
        const release = deferred();
        const blocker = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
            held.resolve();
            await release.promise;
        }, { timeout: 15000 });
        const pending: Promise<T>[] = [];
        try {
            await Promise.race([held.promise, blocker.then(() => { throw new Error("Blocker exited early."); })]);
            pending.push(...writers.map((writer) => writer()));
            if (expectedLockWaiters > 0) await waitLocks(expectedLockWaiters);
            await whileBlocked?.();
            release.resolve();
            await blocker;
            return await Promise.all(pending);
        } finally {
            release.resolve();
            await Promise.allSettled([blocker, ...pending]);
        }
    }
    async function assertTransition(postId: number, version: number) {
        const post = await prisma.postulacion.findUniqueOrThrow({ where: { id: postId } });
        const events = await prisma.postulacionEvento.findMany({ where: { postulacionId: postId }, orderBy: { secuencia: "asc" } });
        expect(post.version).toBe(version);
        expect(events.map((event) => event.secuencia)).toEqual(Array.from({ length: version - 1 }, (_, index) => index + 2));
        expect(events.at(-1)?.estatusNuevo).toBe(post.estatus);
        return post;
    }
    async function outboxes(postId: number) {
        return prisma.outboxEvento.findMany({ where: { postulacionId: postId } });
    }
    const editData = (f: Fixture, capacity: number) => ({ ...f.vacancy, numPosiciones: capacity,
        fecha_limite: f.vacancy.fecha_limite!.toISOString().slice(0, 10) });
    const apply = (f: Fixture) => as(f.students[0].id, async () => {
        const form = new FormData();
        form.set("vacanteId", String(f.vacancy.id));
        form.set("opcionCV", "perfil");
        form.set("aceptaTramitesEstadia", "true"); // la vacante de prueba es de estadía (RN-POS-16)
        const result = await postularVacanteAction(form);
        const posts = await prisma.postulacion.findMany({ where: { vacanteId: f.vacancy.id, estudianteId: f.students[0].estudiante!.id }, select: { id: true } });
        for (const post of posts) postIds.add(post.id);
        return result;
    });

    it("RN-POS-08 RN-POS-09 RN-POS-13 two concurrent selections in one vacancy both succeed, without places, chat or community profiles", async () => {
        const f = await fixture();
        const results = await overlap(f.empresaId, [() => select(f), () => select(f, 1)]);
        expect(results.every((result) => result.success)).toBe(true);
        // DEC-024: sin plazas ni reservas; cada uno con su evento y su correo
        expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        for (const post of f.posts) {
            expect((await assertTransition(post.id, 2)).estatus).toBe("ACEPTADA");
            expect(await outboxes(post.id)).toEqual([expect.objectContaining({ claveDeduplicacion: `seleccion:${post.id}:2` })]);
        }
        expect(await prisma.solicitudContacto.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        expect(await prisma.perfilComunidad.count({ where: { OR: [
            { empresaId: f.empresaId }, { estudianteId: { in: f.students.map((student) => student.estudiante!.id) } },
        ] } })).toBe(0);
    });

    it("RN-POS-11 rejecting without a message sends Joby's default text, with no internal status names", async () => {
        const f = await fixture(1, 1);
        const result = await as(f.company.id, () => cambiarEstatusPostulacionAction({ postulacionId: f.posts[0].id, nuevoEstatus: "RECHAZADA", versionEsperada: 1 }));
        expect(result).toMatchObject({ success: true });
        const predeterminado = MENSAJES_PREDETERMINADOS.RECHAZADA!;
        expect(await prisma.postulacionEvento.findFirstOrThrow({ where: { postulacionId: f.posts[0].id } })).toMatchObject({ estatusNuevo: "RECHAZADA", mensajePublico: predeterminado });
        const [box] = await outboxes(f.posts[0].id);
        expect(box.mensaje).toContain(predeterminado);
        expect(`${box.asunto} ${box.titulo} ${box.mensaje}`).not.toMatch(/RECHAZADA|EN_REVISION/);
    });

    it("DEC-065 RN-POS-08 opening Acreditaciones and Mi Perfil after a selection creates no experience", async () => {
        const f = await fixture(1, 1);
        expect((await select(f)).success).toBe(true);
        expect(await as(f.company.id, () => obtenerSolicitudesValidacionEmpresaAction())).toEqual({ pendientes: [], confirmadas: [], historial: [] });
        expect(await as(f.students[0].id, () => obtenerEstadiasYPostulacionesAceptadasAction())).toEqual([]);
        expect(await prisma.experienciaEstudiante.count({ where: { estudianteId: f.students[0].estudiante!.id } })).toBe(0);
    });

    it("selection versus rejection with the same version resolves once with a consistent event and outbox", async () => {
        const f = await fixture();
        const results = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [() => select(f), () => decision(f)]);
        expect(results.filter((result) => result.success)).toHaveLength(1);
        const post = await assertTransition(f.posts[0].id, 2);
        expect(await prisma.asignacionPlaza.count({ where: { postulacionId: post.id } })).toBe(0);
        expect(await outboxes(post.id)).toHaveLength(1);
    });

    it("duplicate first view at one expected version returns the latest version with one event", async () => {
        const f = await fixture();
        const view = () => as(f.company.id, () => marcarPostulacionVistaAction(f.posts[0].id, 1));
        const results = await overlap(f.empresaId, [view, view]);
        expect(results).toEqual([expect.objectContaining({ success: true, versionActual: 2 }), expect.objectContaining({ success: true, versionActual: 2 })]);
        expect((await assertTransition(f.posts[0].id, 2)).estatus).toBe("VISTA");
    });

    it("student cancel/reactivate preserves the original grace and never queues an email to the company (RN-NOT-03, KAN-43)", async () => {
        const f = await fixture();
        const deadline = new Date(Date.now() + 60000);
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: deadline } });
        expect((await apply(f)).success).toBe(true);
        expect((await as(f.students[0].id, () => cancelarPostulacionAction(f.posts[0].id))).success).toBe(true);
        expect((await as(f.students[0].id, () => reactivarPostulacionAction(f.posts[0].id))).success).toBe(true);
        const post = await assertTransition(f.posts[0].id, 4);
        expect(post.editableHasta).toEqual(deadline);
        expect(await outboxes(post.id)).toEqual([]);
    });

    it("concurrent application edits read one version and only one commits", async () => {
        const f = await fixture();
        const deadline = new Date(Date.now() + 60000);
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: deadline } });
        const results = await overlap(f.empresaId, [() => apply(f), () => apply(f)]);
        expect(results.filter((result) => result.success)).toHaveLength(1);
        expect(results.find((result) => !result.success)?.error).toMatch(/cambi/i);
        expect((await assertTransition(f.posts[0].id, 2)).editableHasta).toEqual(deadline);
        expect(await outboxes(f.posts[0].id)).toHaveLength(0);
    });

    it("concurrent first applications create one candidature, one event and one grace deadline", async () => {
        const f = await fixture();
        await prisma.postulacion.delete({ where: { id: f.posts[0].id } });
        const results = await overlap(f.empresaId, [() => apply(f), () => apply(f)]);
        expect(results.filter((result) => result.success)).toHaveLength(1);
        expect(results.find((result) => !result.success)?.error).toMatch(/cambi/i);
        const posts = await prisma.postulacion.findMany({ where: { vacanteId: f.vacancy.id, estudianteId: f.students[0].estudiante!.id } });
        expect(posts).toHaveLength(1);
        expect(posts[0]).toMatchObject({ estatus: "ENVIADA", version: 1 });
        expect(await prisma.postulacionEvento.findMany({ where: { postulacionId: posts[0].id } })).toEqual([
            expect.objectContaining({ tipo: "CREADA", secuencia: 1, actorId: f.students[0].id }),
        ]);
        // RN-NOT-02, RN-NOT-03 (KAN-43): ni aviso ni correo por postulación; la campana la cuenta al terminar la gracia
        expect(await outboxes(posts[0].id)).toEqual([]);
    });

    it("suspension committed while selection/decision wait invalidates their stale initial authentication", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        // Queue the real admin action first, then admit both stale company writers.
        let suspension: Promise<Awaited<ReturnType<typeof suspenderEmpresa>>> | undefined;
        try {
            const results = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [async () => {
                suspension = as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial integration suspension"));
                await waitLocks(1);
                return select(f);
            }, async () => {
                await waitLocks(1);
                return decision(f);
            }], () => waitLocks(3));
            expect(await suspension).toMatchObject({ success: true });
            expect(results.every((result) => !result.success)).toBe(true);
        } finally {
            await suspension;
        }
        expect((await prisma.empresa.findUniqueOrThrow({ where: { id: f.empresaId } })).estatus_verificacion).toBe("SUSPENDIDA");
        expect((await prisma.postulacion.findUniqueOrThrow({ where: { id: f.posts[0].id } })).version).toBe(1);
        expect(await outboxes(f.posts[0].id)).toHaveLength(0);
        expect((await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).estatus).toBe("PAUSADA");
        expect(await prisma.historialComunicacion.findMany({ where: { empresaId: f.empresaId } })).toEqual([
            expect.objectContaining({ tipo: "SUSPENSION", mensaje: "Artificial integration suspension" }),
        ]);
        expect(await prisma.outboxEvento.findMany({ where: { postulacionId: null, destinatarioEmail: f.company.correo } })).toEqual([
            expect.objectContaining({ tipo: "ESTATUS_EMPRESA", estado: "PENDIENTE", claveDeduplicacion: expect.stringMatching(new RegExp(`^estatus-empresa:${f.empresaId}:`)) }),
        ]);
        expect(runtime.sendEmail).not.toHaveBeenCalled();
    });

    // El trabajo de cierre por lotes sigue para la empresa desactivada y para los trabajos de cupo cubierto
    // encolados antes de KAN-41. Ya no hay plazas, así que se arma como lo dejaba el cupo cubierto.
    async function closedFixture() {
        const f = await fixture(1, 3);
        expect((await select(f, 2)).success).toBe(true);
        const ahora = new Date();
        await prisma.vacante.update({ where: { id: f.vacancy.id }, data: { estatus: "CERRADA", procesoConcluidoAt: ahora, causaConclusion: "CUPO_CUBIERTO", cerrada_en: ahora } });
        await prisma.trabajoCierre.create({ data: { vacanteId: f.vacancy.id, estado: "PENDIENTE", version: 1 } });
        return f;
    }
    it("closure worker versus company review keeps audit sequences consistent and rejects once", async () => {
        const f = await closedFixture();
        await overlap<unknown>(f.empresaId, [() => procesarLoteCierreVacante(), () => decision(f, "EN_REVISION")], undefined, 1);
        await procesarLoteCierreVacante();
        const post = await prisma.postulacion.findUniqueOrThrow({ where: { id: f.posts[0].id } });
        expect(post.estatus).toBe("RECHAZADA");
        await assertTransition(post.id, post.version);
        expect(await prisma.postulacionEvento.count({ where: { postulacionId: post.id, tipo: "RECHAZADA" } })).toBe(1);
        expect((await outboxes(post.id)).filter((box) => box.claveDeduplicacion.startsWith("rechazo-cupo:"))).toHaveLength(1);
    });

    it("two closure workers do not duplicate rejection, event, outbox or processed count", async () => {
        const f = await closedFixture();
        const before = await prisma.trabajoCierre.findFirstOrThrow({ where: { vacanteId: f.vacancy.id } });
        const notifications = await prisma.notificacion.findMany({ where: { usuarioId: { in: f.students.map((student) => student.id) } }, orderBy: { id: "asc" } });
        const revisions = await prisma.bandejaEstado.findMany({ where: { usuarioId: { in: f.students.map((student) => student.id) } }, orderBy: { usuarioId: "asc" } });
        await overlap(f.empresaId, [], async () => {
            const busy = await Promise.all([procesarLoteCierreVacante(), procesarLoteCierreVacante()]);
            expect(busy).toEqual([expect.objectContaining({ busy: true, procesados: 0 }), expect.objectContaining({ busy: true, procesados: 0 })]);
            expect(await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: before.id } })).toEqual(before);
            expect(await prisma.notificacion.findMany({ where: { usuarioId: { in: f.students.map((student) => student.id) } }, orderBy: { id: "asc" } })).toEqual(notifications);
            expect(await prisma.bandejaEstado.findMany({ where: { usuarioId: { in: f.students.map((student) => student.id) } }, orderBy: { usuarioId: "asc" } })).toEqual(revisions);
            for (const post of f.posts.slice(0, 2)) {
                expect(await prisma.postulacion.findUniqueOrThrow({ where: { id: post.id } })).toEqual(post);
                expect(await outboxes(post.id)).toHaveLength(0);
                expect(await prisma.postulacionEvento.count({ where: { postulacionId: post.id } })).toBe(0);
            }
        }, 0);
        const results = await Promise.all([procesarLoteCierreVacante(), procesarLoteCierreVacante()]);
        expect(results.reduce((sum, result) => sum + result.procesados, 0)).toBe(2);
        for (const post of f.posts.slice(0, 2)) {
            expect((await assertTransition(post.id, 2)).estatus).toBe("RECHAZADA");
            expect(await outboxes(post.id)).toHaveLength(1);
        }
        expect(await prisma.trabajoCierre.findFirst({ where: { vacanteId: f.vacancy.id } })).toMatchObject({ estado: "COMPLETADO", procesadas: 2 });
    });

    it("an actual outbox unique violation rolls back assignment, version, event, notification and inbox revision", async () => {
        const f = await fixture();
        const key = `seleccion:${f.posts[0].id}:2`;
        const sentinel = await prisma.outboxEvento.create({ data: { postulacionId: f.posts[0].id, tipo: "TEST_SENTINEL", destinatarioEmail: "sentinel@example.test", asunto: "test", titulo: "test", mensaje: "test", claveDeduplicacion: key } });
        expect((await select(f)).success).toBe(false);
        expect(await prisma.postulacion.findUniqueOrThrow({ where: { id: f.posts[0].id } })).toMatchObject({ estatus: "ENVIADA", version: 1 });
        expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        expect(await prisma.postulacionEvento.count({ where: { postulacionId: f.posts[0].id } })).toBe(0);
        expect(await prisma.notificacion.count({ where: { usuarioId: f.students[0].id } })).toBe(0);
        expect(await prisma.bandejaEstado.findUnique({ where: { usuarioId: f.students[0].id } })).toBeNull();
        expect(await outboxes(f.posts[0].id)).toEqual([sentinel]);
    });

    it("RN-CTA-12 student self-suspension versus selection keeps the application, frees the slot and omits every owned post notification", async () => {
        // Exercise both queue orders without imposing a new actor-retention policy.
        for (const suspensionFirst of [true, false]) {
            const f = await fixture();
            const postId = f.posts[0].id;
            for (const estado of ["PENDIENTE", "ERROR"]) {
                await prisma.outboxEvento.create({ data: { postulacionId: postId, tipo: "POSTULACION_DISPONIBLE",
                    destinatarioEmail: f.company.correo, asunto: "Artificial test", titulo: "Artificial test", mensaje: "Artificial test",
                    claveDeduplicacion: `${runtime.runKey}:${postId}:${estado}`, estado } });
            }
            const suspend = () => as(f.students[0].id, () => suspenderCuentaEstudiante({ passwordActual: "PHASE2_TEST_PASSWORD" }));
            const writers = suspensionFirst ? [suspend, () => select(f)] : [() => select(f), suspend];
            const results = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [
                writers[0], async () => { await waitLocks(1); return writers[1](); },
            ], async () => {
                const user = await prisma.user.findUniqueOrThrow({ where: { id: f.students[0].id } });
                expect(user).toMatchObject({ deletedAt: null, scheduledDeletionAt: null });
                expect(await prisma.postulacion.count({ where: { id: postId } })).toBe(1);
                expect((await outboxes(postId)).map((box) => box.estado).sort()).toEqual(["ERROR", "PENDIENTE"]);
            });
            expect(results[suspensionFirst ? 0 : 1]).toMatchObject({ success: true });
            const selection = results[suspensionFirst ? 1 : 0];
            const user = await prisma.user.findUniqueOrThrow({ where: { id: f.students[0].id } });
            expect(user.estadoCuenta).toBe("BAJA_SOLICITADA");
            expect(user.deletedAt).not.toBeNull();
            expect(user.scheduledDeletionAt!.getTime() - user.deletedAt!.getTime()).toBe(15 * 86400000);
            // RN-CTA-12: nothing is deleted. Selected first stays ACEPTADA; otherwise the baja cancels it.
            const kept = await prisma.postulacion.findUniqueOrThrow({ where: { id: postId } });
            expect(kept.estudianteId).toBe(f.students[0].estudiante!.id);
            expect(kept).toMatchObject(selection.success
                ? { estatus: "ACEPTADA" }
                : { estatus: "CANCELADA", motivoResolucion: "BAJA_ESTUDIANTE" });
            const events = await prisma.postulacionEvento.findMany({ where: { postulacionId: postId }, select: { tipo: true } });
            expect(events.map((event) => event.tipo)).toEqual([selection.success ? "ACEPTADA" : "CANCELADA"]);
            const boxes = await outboxes(postId);
            expect(boxes).toHaveLength(selection.success ? 3 : 2);
            expect(boxes.every((box) => box.estado === "OMITIDO")).toBe(true);
            expect(await prisma.asignacionPlaza.count({ where: { postulacionId: postId } })).toBe(0);
            // RN-NOT-03: the company only hears about it in its bell, with no email
            expect(await prisma.outboxEvento.count({ where: { destinatarioEmail: f.company.correo, tipo: "AVISO_EMPRESA" } })).toBe(0);
            expect(runtime.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: f.students[0].correo, type: "WARNING" }));
        }
        expect(runtime.sendEmail).toHaveBeenCalledTimes(2);
    });

    it("admin suspension outbox unique violation atomically rolls back company, documents, vacancies and history", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        const document = await prisma.documentoVerificacionEmpresa.create({ data: {
            empresaId: f.empresaId, archivoBase64: "ARTIFICIAL_TEST_DOCUMENT", archivoSubidoAt: new Date(), resultado: "PENDIENTE",
        } });
        const uuid = "00000000-0000-4000-8000-000000000002";
        const sentinel = await prisma.outboxEvento.create({ data: {
            tipo: "ESTATUS_EMPRESA", postulacionId: null, destinatarioEmail: f.company.correo,
            asunto: "Artificial sentinel", titulo: "Artificial sentinel", mensaje: "Artificial sentinel",
            claveDeduplicacion: `estatus-empresa:${f.empresaId}:${uuid}`,
        } });
        runtime.forcedUUID = uuid;
        const generatedBefore = vi.mocked(randomUUID).mock.calls.length;
        try {
            expect(await as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial rollback suspension"))).toEqual({ error: "Error al suspender empresa" });
        } finally {
            runtime.forcedUUID = undefined;
        }
        // Key generation occurs after all state/history writes and immediately before the real insert.
        expect(vi.mocked(randomUUID).mock.calls).toHaveLength(generatedBefore + 1);
        expect(vi.mocked(randomUUID).mock.results.at(-1)?.value).toBe(uuid);
        expect(await prisma.empresa.findUniqueOrThrow({ where: { id: f.empresaId } })).toEqual(f.company.empresa);
        expect(await prisma.documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId: f.empresaId } })).toEqual(document);
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toEqual(f.vacancy);
        expect(await prisma.historialComunicacion.count({ where: { empresaId: f.empresaId } })).toBe(0);
        expect(await prisma.outboxEvento.findMany({ where: { postulacionId: null, destinatarioEmail: f.company.correo } })).toEqual([sentinel]);
        expect(runtime.sendEmail).not.toHaveBeenCalled();
    });

    it.each(["PAUSADA", "VENCIDA"] as const)("%s intake without a formal marker permits existing evaluations", async (estatus) => {
        const f = await fixture(2, 3);
        await prisma.vacante.update({ where: { id: f.vacancy.id }, data: { estatus } });
        expect(await decision(f, "EN_REVISION")).toMatchObject({ success: true });
        expect(await select(f, 1)).toMatchObject({ success: true });
        expect(await as(f.company.id, () => cambiarEstatusPostulacionAction({ postulacionId: f.posts[2].id, nuevoEstatus: "RECHAZADA", versionEsperada: 1, mensajePublico: "Artificial integration decision." }))).toMatchObject({ success: true });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ estatus, procesoConcluidoAt: null });
    });

    it("RN-VAC-06 concurrent and repeated closes answer each pending candidate once, grace included, without a closing job", async () => {
        const f = await fixture();
        const deadline = new Date(Date.now() + 60000);
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: deadline } });
        expect((await overlap(f.empresaId, [() => close(f), () => close(f)])).every((result) => result.success)).toBe(true);
        const vacancy = await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } });
        expect(vacancy).toMatchObject({ estatus: "CERRADA", causaConclusion: "CANCELADA_EMPRESA", procesoConcluidoAt: expect.any(Date), cerrada_en: vacancy.procesoConcluidoAt });
        expect(await prisma.trabajoCierre.count({ where: { vacanteId: vacancy.id } })).toBe(0);
        // DEC-067: la que seguía en su gracia también quedó respondida, sin esperar a la tarea diaria
        for (const post of f.posts) {
            expect(await assertTransition(post.id, 2)).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA" });
            expect(await prisma.postulacionEvento.count({ where: { postulacionId: post.id } })).toBe(1);
            expect(await outboxes(post.id)).toHaveLength(1);
        }
        expect(await close(f)).toMatchObject({ success: true, message: "La vacante ya estaba cerrada." });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: vacancy.id } })).toEqual(vacancy);
        for (const post of f.posts) expect(await prisma.postulacionEvento.count({ where: { postulacionId: post.id } })).toBe(1);
    });

    it("RN-VAC-06 a candidate answered by the close during their grace is not announced to the company, and nobody can apply anymore", async () => {
        const f = await fixture();
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: new Date(Date.now() + 60000) } });
        expect((await apply(f)).success).toBe(true);
        expect((await outboxes(f.posts[0].id)).filter((box) => box.tipo === "POSTULACION_DISPONIBLE")).toEqual([]);
        expect(await close(f)).toMatchObject({ success: true });
        // Pasada la gracia, la campana de la empresa no la cuenta: ya tiene respuesta (RN-NOT-02, KAN-43)
        expect((await contarPostulacionesSinAbrir(f.empresaId, new Date(Date.now() + 120000))).total).toBe(0);
        await procesarOutboxEventos();
        expect(await prisma.notificacion.count({ where: { usuarioId: f.company.id } })).toBe(0);
        expect(runtime.sendEmail).not.toHaveBeenCalledWith(expect.objectContaining({ to: f.company.correo }));
        // La vacante cerrada ya no recibe postulaciones
        expect((await apply(f)).success).not.toBe(true);
        expect(await assertTransition(f.posts[0].id, 3)).toMatchObject({ estatus: "RECHAZADA" });
    });

    it("RN-VAC-06 suspension committed before a queued close invalidates stale company approval", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        const results = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [
            () => as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial approval race")),
            async () => { await waitLocks(1); return close(f); },
        ]);
        expect(results[0]).toMatchObject({ success: true });
        expect(results[1].success).not.toBe(true);
        expect(results[1].error).toBeTruthy();
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ estatus: "PAUSADA", procesoConcluidoAt: null, causaConclusion: null });
        expect(await prisma.trabajoCierre.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        for (const post of f.posts) expect(await prisma.postulacionEvento.count({ where: { postulacionId: post.id } })).toBe(0);
    });

    it.each([true, false])("RN-VAC-06 close versus selection honors the real lock order (selection first: %s)", async (selectionFirst) => {
        const f = await fixture();
        const writers = selectionFirst ? [() => select(f), () => close(f)] : [() => close(f), () => select(f)];
        const results = await overlap(f.empresaId, [writers[0], async () => { await waitLocks(1); return writers[1](); }]);
        expect(results[selectionFirst ? 1 : 0]).toMatchObject({ success: true });
        const selection = results[selectionFirst ? 0 : 1];
        expect(selection.success).toBe(selectionFirst);
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ causaConclusion: "CANCELADA_EMPRESA", procesoConcluidoAt: expect.any(Date) });
        expect(await prisma.trabajoCierre.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        // El otro candidato siempre recibe «No seleccionada» en el mismo cierre
        expect(await assertTransition(f.posts[1].id, 2)).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA" });
        if (selectionFirst) {
            expect((await assertTransition(f.posts[0].id, 2)).estatus).toBe("ACEPTADA");
            expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
            expect(await outboxes(f.posts[0].id)).toHaveLength(1);
        } else {
            // La candidatura ya quedó «No seleccionada» con el cierre, así que no se puede seleccionar
            expect(selection.error).toBeTruthy();
            expect(await assertTransition(f.posts[0].id, 2)).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA" });
            expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
            expect(await outboxes(f.posts[0].id)).toEqual([expect.objectContaining({ claveDeduplicacion: `rechazo-cierre-empresa:${f.posts[0].id}:2` })]);
        }
    });

    it("RN-VAC-06 after closing, review, rejection and VISTA-as-decision are rejected without new history", async () => {
        const f = await fixture();
        expect(await close(f)).toMatchObject({ success: true });
        const closed = await prisma.postulacion.findUniqueOrThrow({ where: { id: f.posts[0].id } });
        expect(closed).toMatchObject({ estatus: "RECHAZADA", version: 2 });
        for (const status of ["EN_REVISION", "RECHAZADA", "VISTA"] as const) {
            const result = await decision(f, status);
            expect(result.success).not.toBe(true);
            expect(result.error).toBeTruthy();
        }
        expect(await prisma.postulacion.findUniqueOrThrow({ where: { id: f.posts[0].id } })).toEqual(closed);
        expect(await prisma.postulacionEvento.count({ where: { postulacionId: f.posts[0].id } })).toBe(1);
        expect(await outboxes(f.posts[0].id)).toHaveLength(1);
    });

    it("RN-VAC-06 RN-POS-10 RN-POS-08 closing answers pending candidates at once with company messages and keeps the selected ones", async () => {
        const f = await fixture(1, 4);
        expect((await select(f, 2)).success).toBe(true);
        expect((await select(f, 3)).success).toBe(true);
        const selected = await prisma.postulacion.findMany({ where: { id: { in: f.posts.slice(2).map((post) => post.id) } }, orderBy: { id: "asc" } });
        const selectedBoxes = await prisma.outboxEvento.findMany({ where: { postulacionId: { in: selected.map((post) => post.id) } }, orderBy: { id: "asc" } });
        // Una de las pendientes se acaba de postular: sigue en su gracia (DEC-067)
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: new Date(Date.now() + 60000) } });

        expect(await close(f)).toMatchObject({ success: true, message: "Vacante cerrada. 2 candidatos recibieron «No seleccionada»." });

        const conclusion = await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } });
        for (const [index, post] of f.posts.slice(0, 2).entries()) {
            expect(await assertTransition(post.id, 2)).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA" });
            const events = await prisma.postulacionEvento.findMany({ where: { postulacionId: post.id } });
            expect(events).toEqual([expect.objectContaining({ tipo: "RECHAZADA", actorRol: "EMPRESA", actorId: f.company.id, mensajePublico: expect.stringContaining("empresa dio por concluido") })]);
            const boxes = await outboxes(post.id);
            expect(boxes).toEqual([expect.objectContaining({ claveDeduplicacion: `rechazo-cierre-empresa:${post.id}:2`, mensaje: expect.stringContaining("dio por concluido el proceso"), asunto: expect.stringContaining("empresa") })]);
            expect(boxes[0].mensaje).not.toMatch(/plazas.*asignadas|100%|cupo/i);
            expect(await prisma.notificacion.findMany({ where: { usuarioId: f.students[index].id } })).toEqual([expect.objectContaining({ mensaje: expect.stringContaining("dio por concluido") })]);
            expect((await prisma.bandejaEstado.findUniqueOrThrow({ where: { usuarioId: f.students[index].id } })).revision).toBe(BigInt(1));
        }
        expect(await prisma.postulacion.findMany({ where: { id: { in: selected.map((post) => post.id) } }, orderBy: { id: "asc" } })).toEqual(selected);
        expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        expect(await prisma.outboxEvento.findMany({ where: { postulacionId: { in: selected.map((post) => post.id) } }, orderBy: { id: "asc" } })).toEqual(selectedBoxes);
        // La suspensión posterior no cambia una vacante ya cerrada, y no queda nada para la tarea diaria
        const admin = await adminFixture();
        expect(await as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial preserved offers"))).toMatchObject({ success: true });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ estatus: "CERRADA", procesoConcluidoAt: conclusion.procesoConcluidoAt, causaConclusion: "CANCELADA_EMPRESA" });
        expect(await prisma.trabajoCierre.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false });
    });

    // KAN-40: un estudiante sin postulación en la vacante del fixture, para postular desde cero
    async function withoutApplication(f: Fixture) {
        await prisma.postulacion.delete({ where: { id: f.posts[0].id } });
        return f;
    }
    const edit = (f: Fixture, changes: Record<string, unknown>) => as(f.company.id, () => editarVacanteAction(f.vacancy.id, { ...editData(f, f.vacancy.numPosiciones), ...changes }));

    it("RN-VAC-09 with an applicant the conditions stay fixed, the rest is saved, and once every application is cancelled everything can change", async () => {
        const f = await fixture(1, 1);
        const before = await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } });

        for (const changes of [{ sueldo_min: 9000 }, { modalidad: "PRESENCIAL" }, { municipio: "Bacalar" }, { horario: "08:00 - 14:00" }, { tipo_contrato: "TIEMPO_COMPLETO" }]) {
            expect(await edit(f, { titulo: "Changed title", ...changes })).toEqual({ success: false, error: MENSAJE_CONDICIONES_FIJAS });
        }
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toEqual(before);

        const nuevaFecha = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
        expect(await edit(f, { titulo: "Changed title", descripcion: "A changed description that is long enough.", fecha_limite: nuevaFecha })).toMatchObject({ success: true });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({
            titulo: "Changed title", modalidad: before.modalidad, sueldo_min: before.sueldo_min, tipo_contrato: before.tipo_contrato,
            fecha_limite: new Date(`${nuevaFecha}T00:00:00.000Z`),
        });

        // El postulante cancela dentro de sus 5 minutos: ya no fija las condiciones
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: new Date(Date.now() + 60000) } });
        expect(await as(f.students[0].id, () => cancelarPostulacionAction(f.posts[0].id))).toMatchObject({ success: true });
        expect(await edit(f, { sueldo_min: 9000, modalidad: "PRESENCIAL" })).toMatchObject({ success: true });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ sueldo_min: 9000, modalidad: "PRESENCIAL" });
    });

    it("RN-VAC-09 applying while the company changes conditions: the applicant's copy always matches the vacancy", async () => {
        const f = await withoutApplication(await fixture(1, 1));
        const [applied, edited] = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [() => apply(f), () => edit(f, { sueldo_min: 9999 })]);
        expect(applied.success).toBe(true);
        const post = await prisma.postulacion.findFirstOrThrow({ where: { vacanteId: f.vacancy.id, estudianteId: f.students[0].estudiante!.id } });
        const vacancy = await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } });
        // Si la edición entró antes, la postulación ve el sueldo nuevo; si entró después, se rechazó
        expect((post.vacante_snapshot as { sueldo_min: number | null }).sueldo_min).toBe(vacancy.sueldo_min);
        expect(vacancy.sueldo_min).toBe(edited.success ? 9999 : null);
        if (!edited.success) expect(edited.error).toBe(MENSAJE_CONDICIONES_FIJAS);
    });

    it("RN-VAC-09 a cancelled application whose conditions changed is not reactivated; applying again shows the new ones", async () => {
        const f = await withoutApplication(await fixture(1, 1));
        expect((await apply(f)).success).toBe(true);
        const post = await prisma.postulacion.findFirstOrThrow({ where: { vacanteId: f.vacancy.id, estudianteId: f.students[0].estudiante!.id } });
        expect(await as(f.students[0].id, () => cancelarPostulacionAction(post.id))).toMatchObject({ success: true });
        // La cancelada no fija las condiciones: la empresa puede cambiarlas durante la gracia
        expect(await edit(f, { sueldo_min: 9999 })).toMatchObject({ success: true });

        expect(await as(f.students[0].id, () => reactivarPostulacionAction(post.id))).toEqual({ error: MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR });
        expect(await prisma.postulacion.findUniqueOrThrow({ where: { id: post.id } })).toMatchObject({ estatus: "CANCELADA" });

        expect((await apply(f)).success).toBe(true);
        const sent = await prisma.postulacion.findUniqueOrThrow({ where: { id: post.id } });
        expect(sent.estatus).toBe("ENVIADA");
        expect((sent.vacante_snapshot as { sueldo_min: number | null }).sueldo_min).toBe(9999);
        // Ya con postulante, las condiciones vuelven a quedar fijas
        expect(await edit(f, { sueldo_min: 5000 })).toEqual({ success: false, error: MENSAJE_CONDICIONES_FIJAS });
    });

    it("RN-VAC-01 a company under corrections or suspended can neither edit nor delete its vacancies", async () => {
        const f = await fixture(1, 0);
        for (const estatus of ["REQUIERE_CAMBIOS", "SUSPENDIDA"] as const) {
            await prisma.empresa.update({ where: { id: f.empresaId }, data: { estatus_verificacion: estatus } });
            expect(await edit(f, { titulo: "Changed title" })).toEqual({ success: false, error: "Solo las empresas verificadas pueden editar vacantes." });
            expect(await as(f.company.id, () => eliminarVacanteAction(f.vacancy.id))).toEqual({ success: false, error: "Solo las empresas verificadas pueden eliminar vacantes." });
        }
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toMatchObject({ titulo: f.vacancy.titulo });
    });

    it("RN-VAC-08 a vacancy attached to a community post is neither offered nor deleted; one without history is", async () => {
        const f = await fixture(1, 0);
        const clean = await prisma.vacante.create({ data: {
            empresaId: f.empresaId, titulo: "Clean test vacancy", descripcion: "Artificial integration fixture only.",
            tipo_contrato: "ESTADIA", modalidad: "REMOTO", estado: "Quintana Roo", municipio: "Chetumal",
            habilidades_req: ["TypeScript"], idiomas_req: [], fecha_limite: new Date(Date.now() + 30 * 86400000),
        } });
        vacancies.push(clean.id);
        await prisma.publicacion.create({ data: { empresaId: f.empresaId, contenido: "Artificial post with a vacancy", vacanteId: f.vacancy.id } });

        const listed = await prisma.vacante.findMany({ where: { id: { in: [f.vacancy.id, clean.id] } } });
        expect(await vacantesEliminables(prisma, listed)).toEqual(new Set([clean.id]));
        expect(await as(f.company.id, () => eliminarVacanteAction(f.vacancy.id))).toEqual({ success: false, error: MOTIVO_HISTORIAL_RELACIONADO });
        expect(await prisma.vacante.count({ where: { id: f.vacancy.id } })).toBe(1);
        expect(await as(f.company.id, () => eliminarVacanteAction(clean.id))).toMatchObject({ success: true });
        expect(await prisma.vacante.count({ where: { id: clean.id } })).toBe(0);
    });

    it("RN-VAC-02 applying to a paused, expired or closed vacancy, or to one of a company that is not approved, is rejected", async () => {
        const f = await withoutApplication(await fixture(1, 1));
        const open = { estatus: "ABIERTA" as const, fecha_limite: f.vacancy.fecha_limite, procesoConcluidoAt: null, causaConclusion: null };
        const cases: Array<[string, () => Promise<unknown>]> = [
            ["paused", () => prisma.vacante.update({ where: { id: f.vacancy.id }, data: { estatus: "PAUSADA" } })],
            ["expired", () => prisma.vacante.update({ where: { id: f.vacancy.id }, data: { fecha_limite: new Date("2020-01-01T00:00:00.000Z") } })],
            ["closed", () => prisma.vacante.update({ where: { id: f.vacancy.id }, data: { estatus: "CERRADA", procesoConcluidoAt: new Date(), causaConclusion: "CANCELADA_EMPRESA" } })],
            ["company under corrections", () => prisma.empresa.update({ where: { id: f.empresaId }, data: { estatus_verificacion: "REQUIERE_CAMBIOS" } })],
            ["company suspended", () => prisma.empresa.update({ where: { id: f.empresaId }, data: { estatus_verificacion: "SUSPENDIDA" } })],
        ];
        for (const [, prepare] of cases) {
            await prepare();
            expect(await apply(f)).toEqual({ error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida)." });
            await prisma.vacante.update({ where: { id: f.vacancy.id }, data: open });
            await prisma.empresa.update({ where: { id: f.empresaId }, data: { estatus_verificacion: "APROBADA" } });
        }
        expect(await prisma.postulacion.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        // Abierta, vigente y de empresa aprobada sí recibe
        expect((await apply(f)).success).toBe(true);
    });

    it("physical vacancy deletion versus selection rejects deletion and retains all history and outboxes", async () => {
        const f = await fixture();
        await prisma.outboxEvento.create({ data: { postulacionId: f.posts[0].id, tipo: "POSTULACION_DISPONIBLE",
            destinatarioEmail: f.company.correo, asunto: "Artificial test", titulo: "Artificial test", mensaje: "Artificial test",
            claveDeduplicacion: `postulacion-disponible:${f.posts[0].id}` } });
        const results = await overlap<{ success?: boolean; error?: string }>(f.empresaId, [
            () => select(f), () => as(f.company.id, () => eliminarVacanteAction(f.vacancy.id)),
        ]);
        expect(results[0]).toMatchObject({ success: true });
        expect(results[1]).toMatchObject({ success: false });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } })).toEqual(f.vacancy);
        expect(await prisma.postulacion.count({ where: { vacanteId: f.vacancy.id } })).toBe(2);
        expect(await prisma.asignacionPlaza.count({ where: { vacanteId: f.vacancy.id } })).toBe(0);
        expect((await assertTransition(f.posts[0].id, 2)).estatus).toBe("ACEPTADA");
        const boxes = await outboxes(f.posts[0].id);
        expect(boxes).toHaveLength(2);
        expect(boxes.every((box) => box.estado === "PENDIENTE" && box.procesadoAt === null)).toBe(true);
    });

    it("closure cursor revisits a grace-deferred post after expiry and repeated workers remain idempotent", async () => {
        const f = await closedFixture();
        const inicio = Date.now();
        const deadline = new Date(inicio + 60000);
        await prisma.postulacion.update({ where: { id: f.posts[0].id }, data: { editableHasta: deadline } });
        // Solo se controla Date: conexiones, bloqueos y timers de PostgreSQL siguen siendo reales.
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(inicio);
        try {
            const first = await procesarLoteCierreVacante(1);
            expect(first).toMatchObject({ procesados: 0, finalizado: false, cursor: f.posts[0].id });
            expect(Date.now()).toBeLessThan(deadline.getTime());
            expect(await prisma.postulacionEvento.count({ where: { postulacionId: f.posts[0].id } })).toBe(0);
            expect(await procesarLoteCierreVacante(1)).toMatchObject({ procesados: 1, finalizado: false, cursor: f.posts[1].id });
            expect(await procesarLoteCierreVacante(1)).toMatchObject({ procesados: 0, finalizado: false, cursor: 0 });
            vi.setSystemTime(deadline.getTime() + 20);
            expect(await procesarLoteCierreVacante(1)).toMatchObject({ procesados: 1, finalizado: true, cursor: f.posts[0].id });
            for (const post of f.posts.slice(0, 2)) {
                expect((await assertTransition(post.id, 2)).estatus).toBe("RECHAZADA");
                expect(await outboxes(post.id)).toHaveLength(1);
            }
            const completed = await prisma.trabajoCierre.findFirstOrThrow({ where: { vacanteId: f.vacancy.id } });
            expect(completed).toMatchObject({ estado: "COMPLETADO", procesadas: 2 });
            expect(await procesarLoteCierreVacante(1)).toEqual({ procesados: 0, finalizado: false });
            expect(await procesarLoteCierreVacante(1)).toEqual({ procesados: 0, finalizado: false });
            expect(await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: completed.id } })).toEqual(completed);
        } finally {
            vi.useRealTimers();
        }
    });

    it("suspension preserves terminal vacancies and formal conclusion marks; reactivation never reopens intake", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        const terminal = [];
        for (const [estatus, concluded] of [["CERRADA", false], ["VENCIDA", false], ["CERRADA", true], ["VENCIDA", true], ["ABIERTA", true]] as const) {
            const vacancy = await prisma.vacante.create({ data: {
                ...f.vacancy, id: undefined, estatus, procesoConcluidoAt: concluded ? new Date() : null,
                causaConclusion: concluded ? "CUPO_CUBIERTO" : null, cerrada_en: concluded ? new Date() : null,
            } });
            vacancies.push(vacancy.id);
            terminal.push(vacancy);
        }
        expect(await as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial terminal preservation"))).toMatchObject({ success: true });
        const paused = await prisma.vacante.findUniqueOrThrow({ where: { id: f.vacancy.id } });
        expect(paused.estatus).toBe("PAUSADA");
        for (const vacancy of terminal) expect(await prisma.vacante.findUniqueOrThrow({ where: { id: vacancy.id } })).toEqual(vacancy);
        expect(await as(admin.id, () => reactivarEmpresa(f.empresaId, "Artificial reactivation"))).toMatchObject({ success: true });
        expect(await prisma.vacante.findUniqueOrThrow({ where: { id: paused.id } })).toEqual(paused);
        for (const vacancy of terminal) expect(await prisma.vacante.findUniqueOrThrow({ where: { id: vacancy.id } })).toEqual(vacancy);
    });

    it("a busy older closure cannot starve another company's job", async () => {
        const older = await closedFixture();
        const newer = await closedFixture();
        const job = await prisma.trabajoCierre.findFirstOrThrow({ where: { vacanteId: older.vacancy.id } });
        await prisma.trabajoCierre.update({ where: { id: job.id }, data: { updatedAt: new Date(Date.now() - 60000) } });
        const before = await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: job.id } });
        await overlap(older.empresaId, [], async () => {
            expect(await procesarLoteCierreVacante()).toMatchObject({ procesados: 2, finalizado: true });
            expect(await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: job.id } })).toEqual(before);
            expect(await prisma.trabajoCierre.findFirstOrThrow({ where: { vacanteId: newer.vacancy.id } })).toMatchObject({ estado: "COMPLETADO", procesadas: 2 });
        }, 0);
        expect(await procesarLoteCierreVacante()).toMatchObject({ procesados: 2, finalizado: true });
    });

    it("an inconsistent no-conclusion job becomes ERROR while a valid job still completes idempotently", async () => {
        const invalid = await fixture();
        const job = await prisma.trabajoCierre.create({ data: { vacanteId: invalid.vacancy.id, updatedAt: new Date(Date.now() - 60000) } });
        const valid = await closedFixture();
        expect(await procesarLoteCierreVacante()).toMatchObject({ procesados: 2, finalizado: true });
        expect(await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ estado: "ERROR", procesadas: 0, ultimoError: expect.stringContaining("procesoConcluidoAt") });
        for (const post of invalid.posts) expect(await prisma.postulacion.findUniqueOrThrow({ where: { id: post.id } })).toEqual(post);
        const completed = await prisma.trabajoCierre.findFirstOrThrow({ where: { vacanteId: valid.vacancy.id } });
        const histories = await prisma.postulacionEvento.findMany({ where: { postulacionId: { in: valid.posts.map((post) => post.id) } }, orderBy: { id: "asc" } });
        const boxes = await prisma.outboxEvento.findMany({ where: { postulacionId: { in: valid.posts.map((post) => post.id) } }, orderBy: { id: "asc" } });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false });
        expect(await prisma.trabajoCierre.findUniqueOrThrow({ where: { id: completed.id } })).toEqual(completed);
        expect(await prisma.postulacionEvento.findMany({ where: { postulacionId: { in: valid.posts.map((post) => post.id) } }, orderBy: { id: "asc" } })).toEqual(histories);
        expect(await prisma.outboxEvento.findMany({ where: { postulacionId: { in: valid.posts.map((post) => post.id) } }, orderBy: { id: "asc" } })).toEqual(boxes);
    });

    async function queue(f: Fixture, standalone = false) {
        const row = await prisma.outboxEvento.create({ data: {
            tipo: standalone ? "ESTATUS_EMPRESA" : "CAMBIO_ESTATUS",
            postulacionId: standalone ? null : f.posts[0].id, destinatarioEmail: f.company.correo,
            asunto: "Artificial processor test", titulo: "Artificial processor test", mensaje: "Artificial processor test",
            claveDeduplicacion: `${runtime.runKey}:processor:${randomUUID()}`,
            notBefore: new Date(Date.now() - 1000),
        } });
        queueIds.add(row.id);
        return row;
    }

    /** KAN-43: el procesador de la cola solo envía correos; los avisos de la campana los crea cada acción. */
    async function assertSinAviso(f: Fixture) {
        expect(await prisma.notificacion.count({ where: { usuarioId: f.company.id } })).toBe(0);
        expect(await prisma.bandejaEstado.findUnique({ where: { usuarioId: f.company.id } })).toBeNull();
    }

    it("RN-EMP-06 suspending while a cascade holds the company account waits for it instead of deadlocking (KAN-43 review)", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        const held = deferred();
        const release = deferred();
        // Como la desactivación y la baja (`bloquearCuentaCascada`): primero la cuenta de la empresa, después su Empresa
        const cascade = prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${f.company.id} FOR UPDATE`;
            held.resolve();
            await release.promise;
            await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${f.empresaId} FOR UPDATE`;
        }, { timeout: 15000 });
        try {
            await held.promise;
            const suspension = as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial lock order"));
            await waitLocks(1);
            release.resolve();
            await cascade;
            expect(await suspension).toMatchObject({ success: true });
            // El aviso de la campana quedó en la misma operación
            expect(await prisma.notificacion.count({ where: { usuarioId: f.company.id } })).toBe(1);
        } finally {
            release.resolve();
            await Promise.allSettled([cascade]);
        }
    });

    it("a standalone admin-produced company event is delivered without a post; the worker adds no inbox mutation", async () => {
        const f = await fixture();
        const admin = await adminFixture();
        expect(await as(admin.id, () => suspenderEmpresa(f.empresaId, "Artificial standalone producer"))).toMatchObject({ success: true });
        const row = await prisma.outboxEvento.findFirstOrThrow({ where: { postulacionId: null, destinatarioEmail: f.company.correo } });
        queueIds.add(row.id);
        expect(row).toMatchObject({ tipo: "ESTATUS_EMPRESA", estado: "PENDIENTE" });
        expect(runtime.sendEmail).not.toHaveBeenCalled();
        // RN-EMP-06 (KAN-43): la suspensión dejó su aviso en la campana de la empresa, en la misma operación
        expect(await prisma.notificacion.count({ where: { usuarioId: f.company.id } })).toBe(1);
        const revision = (await prisma.bandejaEstado.findUniqueOrThrow({ where: { usuarioId: f.company.id } })).revision;
        expect(await procesarOutboxEventos()).toEqual({ procesados: 1, omitidos: 0, errores: 0 });
        expect(runtime.sendEmail).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: f.company.correo, idempotencyKey: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) }));
        expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ estado: "ENVIADO", bloqueadoHasta: null });
        expect(await prisma.notificacion.count({ where: { usuarioId: f.company.id } })).toBe(1);
        expect((await prisma.bandejaEstado.findUniqueOrThrow({ where: { usuarioId: f.company.id } })).revision).toBe(revision);
        await procesarOutboxEventos();
        expect(runtime.sendEmail).toHaveBeenCalledTimes(1);
    });

    it("two actual processors sharing a batch send at most once per key", async () => {
        const f = await fixture();
        const post = await queue(f);
        const standalone = await queue(f, true);
        const entered = deferred();
        const release = deferred();
        runtime.sendEmail.mockImplementation(async () => { entered.resolve(); await release.promise; return { success: true, id: "artificial-provider" }; });
        const first = procesarOutboxEventos(2);
        try {
            await Promise.race([entered.promise, first.then(() => { throw new Error("Processor exited before reaching transport."); })]);
            expect(runtime.sendEmail).toHaveBeenCalledTimes(1);
            expect(await procesarOutboxEventos(2)).toEqual({ procesados: 0, omitidos: 0, errores: 0 });
            expect(runtime.sendEmail).toHaveBeenCalledTimes(1);
            release.resolve();
            expect(await first).toMatchObject({ procesados: 2, errores: 0 });
        } finally { release.resolve(); await first; }
        const keys = runtime.sendEmail.mock.calls.map(([options]) => options.idempotencyKey);
        expect(keys).toHaveLength(2);
        expect(new Set(keys).size).toBe(2);
        for (const key of keys) expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        for (const row of [post, standalone]) expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ estado: "ENVIADO", bloqueadoHasta: null, proveedorId: "artificial-provider" });
        await assertSinAviso(f);
        await procesarOutboxEventos();
        expect(runtime.sendEmail).toHaveBeenCalledTimes(2);
        await assertSinAviso(f);
    });

    it("failed email schedules a retry with the same transport key", async () => {
        const f = await fixture();
        const row = await queue(f);
        const now = Date.now();
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(now);
        try {
            runtime.sendEmail.mockResolvedValueOnce({ success: false, error: "Artificial first failure" });
            expect(await procesarOutboxEventos()).toMatchObject({ errores: 1, procesados: 0 });
            const retry = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } });
            expect(retry).toMatchObject({ estado: "PENDIENTE", intentos: 1, bloqueadoHasta: null, ultimoError: "Artificial first failure" });
            expect(retry.notBefore.getTime()).toBe(now + 3 * 60000);
            await assertSinAviso(f);
            expect(await procesarOutboxEventos()).toMatchObject({ procesados: 0, errores: 0 });
            expect(runtime.sendEmail).toHaveBeenCalledTimes(1);
            vi.setSystemTime(retry.notBefore);
            expect(await procesarOutboxEventos()).toMatchObject({ procesados: 1, errores: 0 });
            expect(runtime.sendEmail).toHaveBeenCalledTimes(2);
            expect(runtime.sendEmail.mock.calls[1][0].idempotencyKey).toBe(runtime.sendEmail.mock.calls[0][0].idempotencyKey);
            expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ estado: "ENVIADO", intentos: 1, ultimoError: null });
            await assertSinAviso(f);
        } finally { vi.useRealTimers(); }
    });

    it("RN-NOT-03 a legacy new-application email left in the queue is discarded without transport or inbox (KAN-43)", async () => {
        const f = await fixture();
        const row = await prisma.outboxEvento.create({ data: {
            tipo: "POSTULACION_DISPONIBLE", postulacionId: f.posts[0].id, destinatarioEmail: f.company.correo,
            asunto: "Nueva postulación", titulo: "Nueva postulación", mensaje: "Legacy",
            claveDeduplicacion: `postulacion-disponible:${f.posts[0].id}`, notBefore: new Date(Date.now() - 1000),
        } });
        queueIds.add(row.id);
        expect(await procesarOutboxEventos()).toEqual({ procesados: 0, omitidos: 1, errores: 0 });
        expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({ estado: "OMITIDO", intentos: 0 });
        expect(runtime.sendEmail).not.toHaveBeenCalled();
        await assertSinAviso(f);
    });

    it("an expired owner finishing after a new claim cannot clear the new lease or overwrite cancellation", async () => {
        const f = await fixture();
        const row = await queue(f);
        const entered = [deferred(), deferred()];
        const release = [deferred(), deferred()];
        let sends = 0;
        runtime.sendEmail.mockImplementation(async () => {
            const index = sends++;
            entered[index].resolve();
            await release[index].promise;
            return { success: true, id: `artificial-owner-${index}` };
        });
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(Date.now());
        const first = procesarOutboxEventos();
        let second: ReturnType<typeof procesarOutboxEventos> | undefined;
        try {
            await Promise.race([entered[0].promise, first.then(() => { throw new Error("First owner exited before reaching transport."); })]);
            expect(runtime.sendEmail).toHaveBeenCalledTimes(1);
            const old = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } });
            vi.setSystemTime(old.bloqueadoHasta!.getTime() + 1);
            second = procesarOutboxEventos();
            await Promise.race([entered[1].promise, second.then(() => { throw new Error("New owner exited before reaching transport."); })]);
            expect(runtime.sendEmail).toHaveBeenCalledTimes(2);
            const claimed = await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } });
            expect(claimed.bloqueadoHasta!.getTime()).toBeGreaterThan(old.bloqueadoHasta!.getTime());
            expect(runtime.sendEmail.mock.calls[0][0].idempotencyKey).toBe(runtime.sendEmail.mock.calls[1][0].idempotencyKey);
            release[0].resolve();
            expect(await first).toMatchObject({ procesados: 0, omitidos: 1 });
            expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toEqual(claimed);
            // Otro proceso descarta el correo mientras el segundo dueño sigue enviando
            const cancelled = await prisma.outboxEvento.update({
                where: { id: row.id }, data: { estado: "OMITIDO", bloqueadoHasta: null, ultimoError: "Artificial cancellation" },
            });
            expect(cancelled.estado).toBe("OMITIDO");
            release[1].resolve();
            expect(await second).toMatchObject({ procesados: 0, omitidos: 1 });
            expect(await prisma.outboxEvento.findUniqueOrThrow({ where: { id: row.id } })).toEqual(cancelled);
            await assertSinAviso(f);
        } finally {
            release.forEach((barrier) => barrier.resolve());
            await Promise.allSettled([first, ...(second ? [second] : [])]);
            vi.useRealTimers();
        }
    });

    it("the production transaction helper retries a real PostgreSQL deadlock without duplicate writes", async () => {
        const f = await fixture();
        const ready = [deferred(), deferred()];
        const attempts = [0, 0];
        const run = (index: number) => ejecutarTransaccionSeleccion(async (tx) => {
            attempts[index]++;
            const first = f.posts[index].id;
            const second = f.posts[1 - index].id;
            await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id = ${first} FOR UPDATE`;
            if (attempts[index] === 1) {
                ready[index].resolve();
                await ready[1 - index].promise;
            }
            await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id = ${second} FOR UPDATE`;
            await tx.postulacion.update({ where: { id: first }, data: { version: { increment: 1 } } });
        });
        const results = await Promise.allSettled([run(0), run(1)]);
        expect(results.map((result) => result.status)).toEqual(["fulfilled", "fulfilled"]);
        expect(attempts.reduce((sum, count) => sum + count, 0)).toBe(3);
        for (const post of f.posts) expect((await prisma.postulacion.findUniqueOrThrow({ where: { id: post.id } })).version).toBe(2);
        console.info(`Phase2 real deadlock recovered: callback attempts ${attempts.join("/")}.`);
    });
});
