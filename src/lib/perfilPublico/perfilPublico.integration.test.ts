// @vitest-environment node
// Lo público de KAN-39 contra PostgreSQL de verdad (RN-GEN-03, RN-EMP-14): las columnas de «Compartir mi Perfil» vienen
// apagadas (DEC-093), el CV del perfil público solo sale con el permiso y aprobar a una empresa crea su perfil de comunidad. Solo
// corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local (`joby_test_*`, puerto distinto de 5432) con
// las migraciones aplicadas.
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

import { aprobarEmpresa } from "@/actions/adminEmpresas";
import { updateOpcionesCompartir } from "@/actions/perfil/privacidad";
import { GET as cvPublico } from "@/app/api/cv/publico/[enlace]/route";
import { enlacePerfilPublico } from "@/lib/perfilPublico/enlace";

const PREFIJO = "kan39-int";
const correo = (nombre: string) => `${nombre}.${PREFIJO}@utchetumal.edu.mx`;
const PDF = Buffer.from("%PDF-1.4 cv de prueba kan39");

describe.skipIf(!runtime.url)("perfil público en PostgreSQL (RN-GEN-03, RN-EMP-14)", () => {
    const db = () => runtime.client!;
    let universidadId = 0;
    let carreraId = 0;
    let adminId = 0;

    async function limpiar() {
        await db().outboxEvento.deleteMany({ where: { destinatarioEmail: { contains: PREFIJO } } });
        await db().historialComunicacion.deleteMany({ where: { empresa: { usuario: { correo: { contains: PREFIJO } } } } });
        await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
    }

    async function crearEstudianteConCV() {
        const usuario = await db().user.create({ data: {
            correo: correo("ana"), password_hash: "solo-prueba", rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            estudiante: { create: {
                universidadId, carreraId, nombre: "Ana", apellidoPaterno: "Prueba", matricula: "9939000001",
                tipos_contrato: [], habilidades: [], idiomas: [], perfil_publico: true,
            } },
        }, include: { estudiante: true } });
        const estudianteId = usuario.estudiante!.id;
        const archivo = await db().archivoCV.create({ data: {
            estudianteId, hash: "a".repeat(64), contenido: PDF, tamano: PDF.length,
        } });
        await db().estudiante.update({ where: { id: estudianteId }, data: { cvArchivoId: archivo.id } });
        return { usuarioId: usuario.id, estudianteId };
    }

    const pedirCv = (estudianteId: number) => cvPublico(
        new Request("http://localhost/api/cv/publico/x"),
        { params: Promise.resolve({ enlace: enlacePerfilPublico(estudianteId) }) },
    );
    const comoAdmin = <T,>(accion: () => Promise<T>) => runtime.actores.run(adminId, accion);
    const como = <T,>(usuarioId: number, accion: () => Promise<T>) => runtime.actores.run(usuarioId, accion);

    beforeEach(async () => {
        await limpiar();
        const universidad = await db().universidad.findFirst({ where: { siglas: "UTCH-KAN39" } })
            ?? await db().universidad.create({ data: { nombre: "Universidad de prueba KAN-39", siglas: "UTCH-KAN39", tipo_periodo: "CUATRIMESTRAL" } });
        universidadId = universidad.id;
        const carrera = await db().carrera.findFirst({ where: { nombre: "Carrera de prueba KAN-39" } })
            ?? await db().carrera.create({ data: { nombre: "Carrera de prueba KAN-39" } });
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

    it("RN-GEN-03 DEC-093 un estudiante nuevo tiene el perfil y cada sección apagados hasta que él los active", async () => {
        const { estudianteId } = await crearEstudianteConCV();
        await db().estudiante.update({ where: { id: estudianteId }, data: { perfil_publico: false } });

        expect(await db().estudiante.findUniqueOrThrow({
            where: { id: estudianteId },
            select: {
                perfil_publico: true, compartir_experiencia: true, compartir_proyectos: true, compartir_habilidades: true,
                compartir_idiomas: true, compartir_educacion: true, compartir_cv: true,
            },
        })).toEqual({
            perfil_publico: false, compartir_experiencia: false, compartir_proyectos: false, compartir_habilidades: false,
            compartir_idiomas: false, compartir_educacion: false, compartir_cv: false,
        });
    });

    it("RN-GEN-03 «Compartir mi CV» viene apagado y el CV solo se abre al activarlo; al apagarlo deja de servir (DEC-059)", async () => {
        const { usuarioId, estudianteId } = await crearEstudianteConCV();
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: estudianteId } })).compartir_cv).toBe(false);
        expect((await pedirCv(estudianteId)).status).toBe(404);

        await como(usuarioId, () => updateOpcionesCompartir({ compartir_cv: true }));
        const abierto = await pedirCv(estudianteId);
        expect(abierto.status).toBe(200);
        expect(Buffer.from(await abierto.arrayBuffer()).equals(PDF)).toBe(true);

        await como(usuarioId, () => updateOpcionesCompartir({ perfil_publico: false }));
        expect((await pedirCv(estudianteId)).status).toBe(404);

        await como(usuarioId, () => updateOpcionesCompartir({ perfil_publico: true, compartir_cv: false }));
        expect((await pedirCv(estudianteId)).status).toBe(404);
    });

    it("RN-GEN-03 el CV compartido deja de servir si la cuenta se desactiva (DEC-069)", async () => {
        const { usuarioId, estudianteId } = await crearEstudianteConCV();
        await db().estudiante.update({ where: { id: estudianteId }, data: { compartir_cv: true } });
        expect((await pedirCv(estudianteId)).status).toBe(200);

        await db().user.update({ where: { id: usuarioId }, data: { estadoCuenta: "DESACTIVADA" } });
        expect((await pedirCv(estudianteId)).status).toBe(404);
    });

    it("RN-GEN-03 la lista de campos de «Compartir mi Perfil» no deja cambiar otros datos del estudiante", async () => {
        const { usuarioId, estudianteId } = await crearEstudianteConCV();

        await expect(como(usuarioId, () => updateOpcionesCompartir({ matricula: "0000000000" } as never))).rejects.toThrow();
        expect((await db().estudiante.findUniqueOrThrow({ where: { id: estudianteId } })).matricula).toBe("9939000001");
    });

    async function crearEmpresaPendiente() {
        return db().user.create({ data: {
            correo: correo("empresa"), password_hash: "solo-prueba", rol: "EMPRESA", estadoCuenta: "ACTIVA" as const, verifiedAt: new Date(),
            empresa: { create: {
                nombre_comercial: "Hotel Caribe", nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                estatus_verificacion: "PENDIENTE", rfc: "HCA010101AAA", razon_social: "Hotel Caribe SA de CV",
                estado: "Quintana Roo", municipio: "Othón P. Blanco", contactoAutorizado: true,
                descripcion: "Hotel en Chetumal", logo_url: "https://ejemplo.test/logo.png", fotos_empresa: ["https://ejemplo.test/foto.png"],
                constanciaFiscal: { create: { resultado: "VALIDADA" } },
            } },
        }, include: { empresa: true } });
    }

    it("RN-EMP-14 (HZ-48) aprobar a la empresa crea su perfil de comunidad", async () => {
        const cuenta = await crearEmpresaPendiente();
        const empresaId = cuenta.empresa!.id;
        expect(await db().perfilComunidad.findUnique({ where: { empresaId } })).toBeNull();

        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ success: true });

        expect(await db().perfilComunidad.findUnique({ where: { empresaId } })).toMatchObject({
            presenciaSocialActiva: true, permitirPropuestas: true, mostrarEnInternet: true,
        });
    });

    it("RN-EMP-14 si la empresa ya tenía perfil de comunidad, aprobarla no lo cambia", async () => {
        const cuenta = await crearEmpresaPendiente();
        const empresaId = cuenta.empresa!.id;
        const previo = await db().perfilComunidad.create({ data: {
            empresaId, presenciaSocialActiva: false, permitirPropuestas: false, mostrarEnInternet: false, biografiaCorta: "Hola",
        } });

        expect(await comoAdmin(() => aprobarEmpresa(empresaId))).toEqual({ success: true });

        expect(await db().perfilComunidad.findUniqueOrThrow({ where: { empresaId } })).toMatchObject({
            id: previo.id, presenciaSocialActiva: false, permitirPropuestas: false, biografiaCorta: "Hola",
        });
    });
});
