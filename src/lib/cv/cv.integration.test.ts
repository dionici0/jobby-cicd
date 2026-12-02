// @vitest-environment node
// El CV guardado una sola vez y su dirección con permiso, contra PostgreSQL de verdad (RN-POS-05, DEC-042, HZ-16,
// HZ-58). Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto
// distinto de 5432) con las migraciones aplicadas.
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = await vi.hoisted(async () => {
    // Cada operación lleva su usuario, también cuando dos corren a la vez
    const { AsyncLocalStorage } = await import("node:async_hooks");
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const vacio = { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, actor: new AsyncLocalStorage<number>() };
    if (!elegida) return vacio;
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "8");
    return { ...vacio, url: url.toString() };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => {
    const userId = runtime.actor.getStore();
    return userId ? { userId } : null;
}) }));
vi.mock("@/lib/auth/requireUser", () => ({
    getUsuarioAutenticado: vi.fn(async () => runtime.actor.getStore() && runtime.client!.user.findUnique({
        where: { id: runtime.actor.getStore() },
        include: {
            empresa: true, admin: true,
            estudiante: { include: {
                universidad: true, carrera: true, experiencias: true, proyectos: true, educacion_extra: true,
                experienciasAcreditadas: { where: { postulacionId: null } },
            } },
        },
    })),
}));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn(async () => ({ success: true })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: () => undefined, delete: vi.fn() })), headers: vi.fn(async () => ({ get: () => null })) }));
vi.mock("@/lib/intentPostulacion", () => ({ limpiarIntencionPostular: vi.fn(async () => {}) }));

import { deleteCVAction, uploadCVAction } from "@/actions/cv";
import { postularVacanteAction } from "@/actions/postulaciones";
import { GET as abrirCVPostulacion } from "@/app/api/cv/postulacion/[id]/route";
import { encodeId } from "@/lib/utils/hash";

const PREFIJO = "kan42-cv";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@example.test`;
const pdf = (texto: string) => new File([new Uint8Array(Buffer.from(`%PDF-1.4 ${texto}`))], "cv.pdf", { type: "application/pdf" });

describe.skipIf(!runtime.url)("CV guardado una sola vez en PostgreSQL (RN-POS-05, DEC-042)", () => {
    const db = () => runtime.client!;
    const ids = {} as Record<string, number>;
    let vacantes: number[] = [];

    // Postular deja en la cola el aviso a la empresa; la suite de concurrencia exige la cola vacía
    const limpiarCola = () => db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });

    async function limpiar() {
        await limpiarCola();
        await db().postulacion.deleteMany({ where: { vacante: { titulo: { startsWith: PREFIJO } } } });
        await db().vacante.deleteMany({ where: { titulo: { startsWith: PREFIJO } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
        await db().carrera.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
        await db().universidad.deleteMany({ where: { siglas: PREFIJO } });
    }

    const como = <T>(usuarioId: number, accion: () => Promise<T>) => runtime.actor.run(usuarioId, accion);
    const subir = (texto: string) => como(ids.ana, () => uploadCVAction((() => { const f = new FormData(); f.set("cv", pdf(texto)); return f; })()));
    const postular = (vacanteId: number, cv?: File) => como(ids.ana, () => {
        const f = new FormData();
        f.set("vacanteId", String(vacanteId));
        f.set("opcionCV", cv ? "nuevo" : "perfil");
        if (cv) f.set("nuevo_cv", cv);
        return postularVacanteAction(f);
    });
    const archivosDeAna = () => db().archivoCV.findMany({ where: { estudianteId: ids.estudiante }, orderBy: { id: "asc" } });
    const cvDelPerfil = async () => (await db().estudiante.findUniqueOrThrow({ where: { id: ids.estudiante } })).cvArchivoId;
    const postulacionDe = (vacanteId: number) => db().postulacion.findUniqueOrThrow({
        where: { estudianteId_vacanteId: { estudianteId: ids.estudiante, vacanteId } },
    });

    beforeAll(async () => {
        await limpiar();
        const universidadId = (await db().universidad.create({ data: { nombre: `U ${PREFIJO}`, siglas: PREFIJO, tipo_periodo: "C" } })).id;
        const carreraId = (await db().carrera.create({ data: { nombre: `${PREFIJO} TI` } })).id;
        const ana = await db().user.create({ data: {
            correo: correo("ana"), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre: "Ana", apellidoPaterno: "CV", matricula: "KAN4200001",
                // RN-POS-02: lo básico para postular; el CV lo sube cada prueba
                estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Estudiante de prueba",
                tipos_contrato: [], habilidades: ["SQL"], idiomas: [],
            } },
        }, include: { estudiante: true } });
        ids.ana = ana.id;
        ids.estudiante = ana.estudiante!.id;
        for (const nombre of ["acme", "otra"]) {
            const usuario = await db().user.create({ data: {
                correo: correo(nombre), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA", verifiedAt: new Date(),
                empresa: { create: {
                    nombre_comercial: `${nombre} ${PREFIJO}`, nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                    fotos_empresa: [], estatus_verificacion: "APROBADA",
                } },
            }, include: { empresa: true } });
            ids[nombre] = usuario.id;
            ids[`${nombre}Empresa`] = usuario.empresa!.id;
        }
    });

    beforeEach(async () => {
        await limpiarCola();
        await db().postulacion.deleteMany({ where: { vacante: { titulo: { startsWith: PREFIJO } } } });
        await db().vacante.deleteMany({ where: { titulo: { startsWith: PREFIJO } } });
        await db().estudiante.update({ where: { id: ids.estudiante }, data: { cvArchivoId: null } });
        await db().archivoCV.deleteMany({ where: { estudianteId: ids.estudiante } });
        vacantes = [];
        for (let i = 0; i < 3; i++) {
            vacantes.push((await db().vacante.create({ data: {
                empresaId: ids.acmeEmpresa, titulo: `${PREFIJO} vacante ${i}`, descripcion: "Prueba", tipo_contrato: "TIEMPO_COMPLETO",
                modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA",
                fecha_limite: new Date(Date.now() + 10 * 86400000),
            } })).id);
        }
    });

    afterAll(async () => {
        try {
            await limpiar();
        } finally {
            await runtime.client?.$disconnect();
        }
    });

    it("RN-POS-05 dos postulaciones con el CV del perfil referencian un solo archivo", async () => {
        expect(await subir("perfil")).toMatchObject({ success: true });
        expect(await postular(vacantes[0])).toMatchObject({ success: true });
        expect(await postular(vacantes[1])).toMatchObject({ success: true });
        const archivos = await archivosDeAna();
        expect(archivos).toHaveLength(1);
        expect((await postulacionDe(vacantes[0])).cvArchivoId).toBe(archivos[0].id);
        expect((await postulacionDe(vacantes[1])).cvArchivoId).toBe(archivos[0].id);
        // Subir el mismo PDF otra vez no guarda otra copia
        await subir("perfil");
        expect(await archivosDeAna()).toHaveLength(1);
    });

    it("RN-POS-05 al cambiar el CV del perfil, la empresa sigue viendo el que recibió", async () => {
        await subir("enero");
        await postular(vacantes[0]);
        const deEnero = (await postulacionDe(vacantes[0])).cvArchivoId!;
        await subir("marzo");
        expect(await cvDelPerfil()).not.toBe(deEnero);
        expect((await postulacionDe(vacantes[0])).cvArchivoId).toBe(deEnero);
        const archivo = await db().archivoCV.findUniqueOrThrow({ where: { id: deEnero } });
        expect(Buffer.from(archivo.contenido).toString()).toBe("%PDF-1.4 enero");
        // Quitar el CV del perfil tampoco se lo quita a la postulación
        expect(await como(ids.ana, () => deleteCVAction())).toEqual({ success: true });
        expect((await postulacionDe(vacantes[0])).cvArchivoId).toBe(deEnero);
        expect(await archivosDeAna()).toHaveLength(1);
    });

    it("DEC-042 (opción A) el archivo que nada usa se borra: al reemplazarlo, al quitarlo y al editar la postulación", async () => {
        await subir("abril");
        const deAbril = (await cvDelPerfil())!;
        await subir("mayo");
        expect(await db().archivoCV.count({ where: { id: deAbril } })).toBe(0);
        await como(ids.ana, () => deleteCVAction());
        expect(await archivosDeAna()).toHaveLength(0);

        // Un CV subido solo para una vacante y cambiado por el del perfil dentro de los 5 minutos
        await subir("perfil");
        await postular(vacantes[2], pdf("solo para esta"));
        const soloParaEsta = (await postulacionDe(vacantes[2])).cvArchivoId!;
        expect(soloParaEsta).not.toBe(await cvDelPerfil());
        expect(await postular(vacantes[2])).toMatchObject({ success: true });
        expect((await postulacionDe(vacantes[2])).cvArchivoId).toBe(await cvDelPerfil());
        expect(await db().archivoCV.count({ where: { id: soloParaEsta } })).toBe(0);
    });

    it("RN-POS-05 postular y cambiar el CV del perfil a la vez: la postulación queda con un archivo que existe", async () => {
        await subir("antes");
        for (let i = 0; i < 3; i++) {
            const [postulada, subida] = await Promise.all([postular(vacantes[i]), subir(`a la vez ${i}`)]);
            expect(postulada).toMatchObject({ success: true });
            expect(subida).toMatchObject({ success: true });
            const { cvArchivoId } = await postulacionDe(vacantes[i]);
            expect(cvArchivoId).not.toBeNull();
            expect(await db().archivoCV.count({ where: { id: cvArchivoId! } })).toBe(1);
        }
        // Ningún archivo queda sin uso
        const enUso = new Set([await cvDelPerfil(), ...(await db().postulacion.findMany({ where: { estudianteId: ids.estudiante } })).map((p) => p.cvArchivoId)]);
        for (const archivo of await archivosDeAna()) expect(enUso.has(archivo.id)).toBe(true);
    });

    it("RN-POS-05 dos postulaciones a la vez a empresas distintas, con el mismo CV nuevo o con una edición en medio, quedan con un archivo que existe", async () => {
        const deOtra = async (n: number) => (await db().vacante.create({ data: {
            empresaId: ids.otraEmpresa, titulo: `${PREFIJO} otra ${n}`, descripcion: "Prueba", tipo_contrato: "TIEMPO_COMPLETO",
            modalidad: "PRESENCIAL", habilidades_req: [], idiomas_req: [], estatus: "ABIERTA", fecha_limite: new Date(Date.now() + 10 * 86400000),
        } })).id;
        await subir("perfil");
        // El mismo PDF nuevo en dos postulaciones a la vez: un solo archivo, sin error por la llave única
        const otra1 = await deOtra(1);
        const [a, b] = await Promise.all([postular(vacantes[0], pdf("el mismo")), postular(otra1, pdf("el mismo"))]);
        expect(a).toMatchObject({ success: true });
        expect(b).toMatchObject({ success: true });
        const [pa, pb] = [await postulacionDe(vacantes[0]), await postulacionDe(otra1)];
        expect(pa.cvArchivoId).not.toBeNull();
        expect(pb.cvArchivoId).toBe(pa.cvArchivoId);

        // Una edición deja sin uso el archivo X mientras otra postulación reutiliza X: la segunda no se queda sin CV
        await postular(vacantes[1], pdf("equis"));
        const otra2 = await deOtra(2);
        const [edicion, nueva] = await Promise.all([postular(vacantes[1]), postular(otra2, pdf("equis"))]);
        expect(edicion).toMatchObject({ success: true });
        expect(nueva).toMatchObject({ success: true });
        const { cvArchivoId } = await postulacionDe(otra2);
        expect(cvArchivoId).not.toBeNull();
        expect(await db().archivoCV.count({ where: { id: cvArchivoId! } })).toBe(1);
    });

    it("RN-POS-05 la dirección del CV se abre para la empresa de la vacante y no para otra", async () => {
        await subir("para la empresa");
        await postular(vacantes[0]);
        const postulacion = await postulacionDe(vacantes[0]);
        // Pasa la gracia de 5 minutos (RN-POS-04): la empresa ya la puede ver
        await db().postulacion.update({ where: { id: postulacion.id }, data: { editableHasta: new Date(Date.now() - 60_000) } });
        const abrir = (usuarioId: number) => como(usuarioId, () =>
            abrirCVPostulacion(new Request("http://localhost/api/cv"), { params: Promise.resolve({ id: encodeId(postulacion.id) }) }));

        const propia = await abrir(ids.acme);
        expect(propia.status).toBe(200);
        expect(Buffer.from(await propia.arrayBuffer()).toString()).toBe("%PDF-1.4 para la empresa");
        expect((await abrir(ids.otra)).status).toBe(404);
        expect((await abrir(ids.ana)).status).toBe(200);
    });
});
