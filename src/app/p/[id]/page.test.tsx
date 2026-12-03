import { renderToStaticMarkup } from "react-dom/server";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { EstadoCuenta } from "@prisma/client";
import { enlacePerfilPublico } from "@/lib/perfilPublico/enlace";

const mocks = vi.hoisted(() => ({
    getSession: vi.fn(),
    getUsuarioAutenticado: vi.fn(),
    findEstudiante: vi.fn(),
    findPerfil: vi.fn(),
    findPerfilVisitante: vi.fn(),
    findPublicaciones: vi.fn(),
    contarSeguimientos: vi.fn(),
    tarjeta: vi.fn(),
}));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.getUsuarioAutenticado }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        estudiante: { findUnique: mocks.findEstudiante },
        perfilComunidad: { findUnique: mocks.findPerfil, findFirst: mocks.findPerfilVisitante },
        publicacion: { findMany: mocks.findPublicaciones },
        seguimiento: { count: mocks.contarSeguimientos },
    },
}));
vi.mock("next/navigation", () => ({ notFound: (): never => { throw new Error("NOT_FOUND"); } }));
vi.mock("@/components/comunidad/PublicacionCard", () => ({ default: (props: unknown) => { mocks.tarjeta(props); return null; } }));

import PublicProfilePage, { metadata } from "./page";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

const ESTUDIANTE_ID = 3;
const USUARIO_ID = 7;
const PERFIL_ID = 11;

function estudianteFixture(estadoCuenta: EstadoCuenta) {
    return {
        id: ESTUDIANTE_ID,
        usuarioId: USUARIO_ID,
        usuario: { estadoCuenta },
        perfil_publico: true,
        nombre: "Ana",
        apellidoPaterno: "Pérez",
        apellidoMaterno: null,
        foto_perfil_url: null,
        bio: null,
        matricula: "MAT-2026-0042",
        estado: null,
        municipio: null,
        reubicacion: "NO_DISPONIBLE",
        tipos_contrato: [],
        habilidades: [],
        idiomas: [],
        cvArchivoId: null,
        compartir_cv: false,
        carrera: { nombre: "Software" },
        universidad: { nombre: "UT Chetumal", siglas: "UTCH" },
        experienciasAcreditadas: [],
        proyectos: [],
        educacion_extra: [],
        compartir_experiencia: false,
        compartir_proyectos: false,
        compartir_habilidades: false,
        compartir_idiomas: false,
        compartir_educacion: false,
    };
}

const ENLACE = enlacePerfilPublico(ESTUDIANTE_ID);

async function abrirPerfil(id = ENLACE): Promise<string> {
    const pagina = await PublicProfilePage({ params: Promise.resolve({ id }) });
    return renderToStaticMarkup(pagina as ReactElement);
}

describe("/p/[id] (perfil público del estudiante)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.getSession.mockResolvedValue(null);
        mocks.getUsuarioAutenticado.mockResolvedValue(null);
        mocks.findPerfil.mockResolvedValue({ id: PERFIL_ID, presenciaSocialActiva: true });
        mocks.findPublicaciones.mockResolvedValue([]);
        mocks.contarSeguimientos.mockResolvedValue(0);
    });

    it("RN-GEN-05: lee el estado de la cuenta del estudiante", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));

        await abrirPerfil();

        const { include } = mocks.findEstudiante.mock.calls[0][0];
        expect(include.usuario).toEqual({ select: { estadoCuenta: true } });
    });

    it.each([EstadoCuenta.DESACTIVADA, EstadoCuenta.BAJA_SOLICITADA, EstadoCuenta.PENDIENTE])(
        "RN-GEN-05: con la cuenta %s se muestra como perfil no disponible, sin datos ni publicaciones",
        async (estado) => {
            mocks.findEstudiante.mockResolvedValue(estudianteFixture(estado));

            const html = await abrirPerfil();

            expect(html).toContain("Acceso Restringido");
            expect(html).not.toContain("Ana");
            expect(mocks.findPublicaciones).not.toHaveBeenCalled();
            expect(mocks.contarSeguimientos).not.toHaveBeenCalled();
        },
    );

    it("RN-GEN-05: su dueño sí ve su propio perfil aunque la cuenta no esté activa", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.PENDIENTE));
        mocks.getSession.mockResolvedValue({ userId: USUARIO_ID });

        const html = await abrirPerfil();

        expect(html).not.toContain("Acceso Restringido");
        expect(html).toContain("Ana");
    });

    it("DEC-097 sin seguidores, «siguiendo» ni solicitudes; sin sesión solo ve lo público", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));

        const html = await abrirPerfil();

        expect(html).toContain("Ana");
        expect(html).not.toContain("seguidores");
        expect(html).not.toContain("solicitud de seguimiento");
        expect(mocks.contarSeguimientos).not.toHaveBeenCalled();
        expect(mocks.findPublicaciones.mock.calls[0][0].where).toMatchObject({ audiencia: { in: ["PUBLICA"] } });
    });

    it("DEC-097 con sesión ve también sus publicaciones de «Comunidad Joby», como en el muro", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));
        mocks.getUsuarioAutenticado.mockResolvedValue({ id: 90, estudiante: { id: 99 }, empresa: null });

        await abrirPerfil();

        expect(mocks.findPublicaciones.mock.calls[0][0].where).toMatchObject({ audiencia: { in: ["PUBLICA", "COMUNIDAD_JOBY"] } });
    });

    it("RN-GEN-01 con la comunidad apagada no consulta su perfil, seguidores ni publicaciones, y no los muestra", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");

        const html = await abrirPerfil();

        expect(html).toContain("Ana");
        expect(html).not.toContain("seguidores");
        expect(mocks.findPerfil).not.toHaveBeenCalled();
        expect(mocks.findPerfilVisitante).not.toHaveBeenCalled();
        expect(mocks.findPublicaciones).not.toHaveBeenCalled();
        expect(mocks.contarSeguimientos).not.toHaveBeenCalled();
        vi.unstubAllEnvs();
    });

    it("RN-GEN-03 (DEC-072) pide a los buscadores no indexarlo", () => {
        expect(metadata.robots).toEqual({ index: false });
    });

    it("RN-GEN-03 (HZ-76) un enlace alterado o con el formato anterior no abre ningún perfil", async () => {
        const firma = ENLACE.slice(ENLACE.indexOf("-") + 1);
        await expect(abrirPerfil(`4-${firma}`)).rejects.toThrow("NOT_FOUND");
        await expect(abrirPerfil("0123456789abcdef0123456789abcdef:abcd")).rejects.toThrow("NOT_FOUND");
        expect(mocks.findEstudiante).not.toHaveBeenCalled();
    });

    it("RN-GEN-03 (DEC-059) nunca muestra la matrícula", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));

        const html = await abrirPerfil();

        expect(html).toContain("Ana");
        expect(html).not.toContain("MAT-2026-0042");
    });

    it("RN-GEN-03 sin «Compartir mi CV» no hay CV, aunque lo haya subido", async () => {
        mocks.findEstudiante.mockResolvedValue({ ...estudianteFixture(EstadoCuenta.ACTIVA), cvArchivoId: 55 });

        const html = await abrirPerfil();

        expect(html).not.toContain("/api/cv/publico/");
        expect(html).not.toContain("Ver CV");
        expect(mocks.findEstudiante.mock.calls[0][0].include).not.toHaveProperty("cvArchivo");
    });

    it("RN-GEN-03 con «Compartir mi CV» el CV se abre por su dirección con permiso, no incrustado", async () => {
        mocks.findEstudiante.mockResolvedValue({ ...estudianteFixture(EstadoCuenta.ACTIVA), cvArchivoId: 55, compartir_cv: true });

        const html = await abrirPerfil();

        expect(html).toContain(`href="/api/cv/publico/${ENLACE}"`);
        expect(html).toContain("Ver CV");
        expect(html).not.toContain("data:application/pdf");
    });

    it("RN-GEN-03 con «Compartir mi CV» pero sin CV subido no muestra el botón", async () => {
        mocks.findEstudiante.mockResolvedValue({ ...estudianteFixture(EstadoCuenta.ACTIVA), compartir_cv: true });

        expect(await abrirPerfil()).not.toContain("Ver CV");
    });

    it("RN-GEN-03 no promete un CV verificado", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));

        const html = await abrirPerfil();

        expect(html).not.toContain("verificado");
        expect(html).toContain("Perfil compartido por el estudiante");
    });

    it("RN-GEN-03 el nombre del autor en sus publicaciones lleva a este mismo enlace", async () => {
        mocks.findEstudiante.mockResolvedValue(estudianteFixture(EstadoCuenta.ACTIVA));
        mocks.findPublicaciones.mockResolvedValue([{
            id: 1, contenido: "Hola", audiencia: "PUBLICA", createdAt: new Date(), empresa: null,
            autorPerfil: { estudiante: { id: ESTUDIANTE_ID, nombre: "Ana", apellidoPaterno: "Pérez", foto_perfil_url: null, carrera: { nombre: "Software" } } },
            conteoReacciones: 0, conteoComentarios: 0, reacciones: [],
        }]);

        await abrirPerfil();

        expect(mocks.tarjeta.mock.calls[0][0].publicacion.autorEstudiante.enlacePerfil).toBe(ENLACE);
    });

    it.each([
        { caso: "en una empresa de Joby", exp: { empresa: { nombre_comercial: "Hotel Caribe", estatus_verificacion: "APROBADA", usuario: { estadoCuenta: EstadoCuenta.ACTIVA } }, empresaNombreExterno: null }, texto: "Hotel Caribe" },
        { caso: "en una empresa que ya no se muestra (RN-GEN-05)", exp: { empresa: { nombre_comercial: "Oculta SA", estatus_verificacion: "SUSPENDIDA", usuario: { estadoCuenta: EstadoCuenta.ACTIVA } }, empresaNombreExterno: null }, texto: "Usuario no disponible" },
        { caso: "externa", exp: { empresa: null, empresaNombreExterno: "Taller López" }, texto: "Taller López" },
    ])("HZ-107 la experiencia $caso muestra «$texto»", async ({ exp, texto }) => {
        mocks.findEstudiante.mockResolvedValue({
            ...estudianteFixture(EstadoCuenta.ACTIVA), compartir_experiencia: true,
            experienciasAcreditadas: [{ id: 1, puestoFuncion: "Recepción", fechaInicio: new Date("2026-05-01T12:00:00Z"), fechaFin: null, aportacionLogro: null, actividades: null, ...exp }],
        });

        const html = await abrirPerfil();

        expect(html).toContain(texto);
        expect(html).not.toContain("Oculta SA");
        expect(html).not.toContain("Empresa externa");
    });
});
