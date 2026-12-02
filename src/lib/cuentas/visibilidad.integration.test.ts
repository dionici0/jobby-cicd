// @vitest-environment node
// RN-GEN-05 contra PostgreSQL de verdad: los filtros de visibilidad no pisan los `OR`/`AND` que ya había
// y nunca ocultan lo propio. Solo corre con JOBY_TEST_DATABASE_URL apuntando a una base de prueba local
// (`joby_test_*`, puerto distinto de 5432) con las migraciones aplicadas.
import type { EstadoCuenta, EstatusEmpresa, PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30000, hookTimeout: 30000 });

const runtime = vi.hoisted(() => {
    const elegida = process.env.JOBY_TEST_DATABASE_URL;
    const vacio = { url: undefined as string | undefined, client: undefined as PrismaClient | undefined, viewer: undefined as unknown };
    if (!elegida) return vacio;
    const url = new URL(elegida);
    const base = decodeURIComponent(url.pathname.slice(1));
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    if (!["postgres:", "postgresql:"].includes(url.protocol) || !local || !/^\d+$/.test(url.port) ||
        Number(url.port) === 5432 || !/^joby_test_[a-zA-Z0-9_]+$/.test(base)) {
        throw new Error("JOBY_TEST_DATABASE_URL insegura: se necesita una base joby_test_* local en un puerto de prueba.");
    }
    url.searchParams.set("connection_limit", "5");
    return { ...vacio, url: url.toString() };
});

vi.mock("@/lib/prisma", async () => {
    const { PrismaClient } = await import("@prisma/client");
    if (!runtime.url) return { prisma: undefined };
    runtime.client = new PrismaClient({ datasources: { db: { url: runtime.url } } });
    return { prisma: runtime.client };
});
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn(async () => runtime.viewer) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

import { obtenerMuroComunidadAction } from "@/actions/comunidad/publicaciones";
import { obtenerComentariosPublicacionAction } from "@/actions/comunidad/comentarios";
import { obtenerConexionesAction } from "@/actions/comunidad/conexiones";
import { PERFIL_VISIBLE } from "./visibilidad";

const PREFIJO = "kan45-vis";
type Cuenta = Awaited<ReturnType<typeof crearCuenta>>;
type Comentario = { contenido: string; autorPerfil: { noDisponible?: boolean; estudiante?: { nombre: string } | null; empresa?: { nombre_comercial: string } | null } };

let universidadId = 0;
let carreraId = 0;
const db = () => runtime.client!;

async function limpiar() {
    await db().comentarioPublicacion.deleteMany({ where: { autorUsuario: { correo: { contains: PREFIJO } } } });
    await db().publicacion.deleteMany({ where: { creadoPorUsuario: { correo: { contains: PREFIJO } } } });
    await db().user.deleteMany({ where: { correo: { contains: PREFIJO } } });
}

async function crearCuenta(nombre: string, datos:
    { rol: "ESTUDIANTE"; estadoCuenta: EstadoCuenta; matricula: string } |
    { rol: "EMPRESA"; estatus: EstatusEmpresa }) {
    const esEstudiante = datos.rol === "ESTUDIANTE";
    const u = await db().user.create({
        data: {
            correo: `${nombre}.${PREFIJO}@utchetumal.edu.mx`, password_hash: "solo-prueba", rol: datos.rol,
            estadoCuenta: esEstudiante ? datos.estadoCuenta : "ACTIVA", verifiedAt: new Date(),
            ...(esEstudiante
                ? { estudiante: { create: {
                    universidadId, carreraId, nombre, apellidoPaterno: "Prueba", matricula: datos.matricula,
                    tipos_contrato: [], habilidades: [], idiomas: [],
                } } }
                : { empresa: { create: {
                    nombre_comercial: nombre, nombre: "Rita", apellidoPaterno: "Prueba", cargo_contacto: "RH",
                    fotos_empresa: [], estatus_verificacion: datos.estatus,
                } } }),
        },
        include: { estudiante: true, empresa: true },
    });
    const perfil = await db().perfilComunidad.create({ data: esEstudiante
        ? { estudianteId: u.estudiante!.id, presenciaSocialActiva: true }
        : { empresaId: u.empresa!.id, presenciaSocialActiva: true } });
    return { u, perfil, viewer: { id: u.id, rol: datos.rol, estudiante: u.estudiante, empresa: u.empresa } };
}

async function publicar(quien: Cuenta, contenido: string) {
    return db().publicacion.create({ data: {
        autorPerfilId: quien.perfil.id, creadoPorUsuarioId: quien.u.id, contenido, empresaId: quien.u.empresa?.id ?? null,
    } });
}

describe.skipIf(!runtime.url)("RN-GEN-05 en PostgreSQL", () => {
    let ana: Cuenta, beto: Cuenta, caro: Cuenta, dani: Cuenta, suspendida: Cuenta, aprobada: Cuenta;
    let publicacionAprobada: { id: number };

    beforeAll(async () => {
        await limpiar();
        universidadId = (await db().universidad.create({ data: { nombre: `U ${PREFIJO}`, siglas: PREFIJO, tipo_periodo: "C" } })).id;
        carreraId = (await db().carrera.create({ data: { nombre: `C ${PREFIJO}` } })).id;
        ana = await crearCuenta("ana", { rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", matricula: "VIS0001" });
        beto = await crearCuenta("beto", { rol: "ESTUDIANTE", estadoCuenta: "DESACTIVADA", matricula: "VIS0002" });
        caro = await crearCuenta("caro", { rol: "ESTUDIANTE", estadoCuenta: "BAJA_SOLICITADA", matricula: "VIS0003" });
        dani = await crearCuenta("dani", { rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", matricula: "VIS0004" });
        suspendida = await crearCuenta("Suspendida SA", { rol: "EMPRESA", estatus: "SUSPENDIDA" });
        aprobada = await crearCuenta("Aprobada SA", { rol: "EMPRESA", estatus: "APROBADA" });

        await publicar(ana, "post ana");
        await publicar(beto, "post beto");
        await publicar(caro, "post caro");
        await publicar(suspendida, "post suspendida");
        publicacionAprobada = await publicar(aprobada, "post aprobada");
        await db().comentarioPublicacion.createMany({ data: [
            { publicacionId: publicacionAprobada.id, autorPerfilId: beto.perfil.id, autorUsuarioId: beto.u.id, contenido: "comentario beto" },
            { publicacionId: publicacionAprobada.id, autorPerfilId: ana.perfil.id, autorUsuarioId: ana.u.id, contenido: "comentario ana" },
            { publicacionId: publicacionAprobada.id, autorPerfilId: suspendida.perfil.id, autorUsuarioId: suspendida.u.id, contenido: "comentario suspendida" },
        ] });
        await db().seguimiento.createMany({ data: [
            { seguidorPerfilId: ana.perfil.id, seguidoPerfilId: aprobada.perfil.id },
            { seguidorPerfilId: beto.perfil.id, seguidoPerfilId: aprobada.perfil.id },
            { seguidorPerfilId: suspendida.perfil.id, seguidoPerfilId: aprobada.perfil.id },
        ] });
        await db().conexionEstudiante.createMany({ data: [
            { solicitantePerfilId: ana.perfil.id, receptorPerfilId: beto.perfil.id, estatus: "ACEPTADA" },
            { solicitantePerfilId: dani.perfil.id, receptorPerfilId: ana.perfil.id, estatus: "ACEPTADA" },
            { solicitantePerfilId: caro.perfil.id, receptorPerfilId: ana.perfil.id, estatus: "PENDIENTE" },
        ] });
    });

    afterAll(async () => {
        await limpiar();
        await db().carrera.deleteMany({ where: { nombre: `C ${PREFIJO}` } });
        await db().universidad.deleteMany({ where: { siglas: PREFIJO } });
        await db().$disconnect();
    });

    async function textosDelMuro(viewer: Cuenta) {
        runtime.viewer = viewer.viewer;
        const resultado = await obtenerMuroComunidadAction({ limite: 50 }) as { publicaciones: { contenido: string }[] };
        return resultado.publicaciones.map((p) => p.contenido).filter((t) => t.startsWith("post ")).sort();
    }

    it("RN-GEN-05 el muro de un estudiante activo solo trae autores que se muestran", async () => {
        expect(await textosDelMuro(ana)).toEqual(["post ana", "post aprobada"]);
    });

    it("RN-GEN-05 una empresa suspendida sigue viendo sus propias publicaciones", async () => {
        expect(await textosDelMuro(suspendida)).toEqual(["post ana", "post aprobada", "post suspendida"]);
    });

    it("RN-GEN-05 los comentarios de cuentas ocultas quedan como no disponibles, salvo para su autor", async () => {
        runtime.viewer = ana.viewer;
        const resultado = await obtenerComentariosPublicacionAction({ publicacionId: publicacionAprobada.id, limite: 20 }) as { comentarios: Comentario[] };
        expect(resultado.comentarios.map((c) => [
            c.contenido, Boolean(c.autorPerfil.noDisponible),
            c.autorPerfil.estudiante?.nombre ?? c.autorPerfil.empresa?.nombre_comercial ?? null,
        ])).toEqual([
            ["comentario beto", true, null],
            ["comentario ana", false, "ana"],
            ["comentario suspendida", true, null],
        ]);

        runtime.viewer = suspendida.viewer;
        const propio = (await obtenerComentariosPublicacionAction({ publicacionId: publicacionAprobada.id, limite: 20 }) as { comentarios: Comentario[] })
            .comentarios.find((c) => c.contenido === "comentario suspendida");
        expect(propio?.autorPerfil.noDisponible).toBeFalsy();
    });

    it("RN-GEN-05 los seguidores solo cuentan perfiles que se muestran", async () => {
        expect(await db().seguimiento.count({ where: { seguidoPerfilId: aprobada.perfil.id, seguidor: PERFIL_VISIBLE } })).toBe(1);
    });

    it("RN-GEN-05 las conexiones solo traen contrapartes que se muestran", async () => {
        runtime.viewer = ana.viewer;
        const resultado = await obtenerConexionesAction() as { conexiones: unknown[]; recibidas: unknown[] };
        expect(resultado.conexiones).toHaveLength(1);
        expect(resultado.recibidas).toHaveLength(0);
    });
});
