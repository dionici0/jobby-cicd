import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        publicacion: { findUnique: vi.fn() },
        comentarioPublicacion: { findMany: vi.fn(), findUnique: vi.fn(), groupBy: vi.fn() },
        $transaction: vi.fn(),
    },
}));
vi.mock("./helpers", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./helpers")>()),
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/lib/comunidad/limiteFrecuencia", () => ({ revisarLimiteFrecuencia: vi.fn(async () => ({ permitido: true })) }));
vi.mock("@/lib/notificaciones/crearNotificacion", () => ({ crearNotificacion: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
    crearComentarioAction, obtenerComentariosPublicacionAction, obtenerMasRespuestasHiloAction,
} from "./comentarios";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "./helpers";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { AVISO_SIN_PRESENCIA_SOCIAL } from "./helpers";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";

const MI_USUARIO_ID = 40;
const MI_PERFIL_ID = 5;
const MASCARA = { noDisponible: true, dadoDeBaja: false, estudiante: null, empresa: null };

const perfilEstudiante = (estadoCuenta: string) => ({
    id: 9, estudianteId: 3, empresaId: null, biografiaCorta: "Bio de Ana",
    estudiante: {
        id: 3, nombre: "Ana", apellidoPaterno: "Paz", foto_perfil_url: "https://foto.test/ana.png",
        carrera: { nombre: "TI" }, usuario: { estadoCuenta },
    },
    empresa: null,
});
const perfilEmpresa = (estatus_verificacion: string) => ({
    id: 10, estudianteId: null, empresaId: 2, biografiaCorta: null,
    estudiante: null,
    empresa: {
        id: 2, nombre_comercial: "Empresa Uno", logo_url: "https://logo.test/uno.png",
        estatus_verificacion, usuario: { estadoCuenta: "ACTIVA" },
    },
});
const comentario = (id: number, autorPerfil: object, cambios: object = {}) => ({
    id, publicacionId: 77, parentId: null, raizId: null, autorPerfilId: 9, autorUsuarioId: 50,
    contenido: `Texto ${id}`, activo: true, ocultoPorModeracion: false, createdAt: new Date(), autorPerfil,
    ...cambios,
});

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: MI_USUARIO_ID, rol: "ESTUDIANTE" } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: MI_PERFIL_ID, presenciaSocialActiva: true }, tipo: "ESTUDIANTE", entidadId: 3 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
});

describe("obtenerComentariosPublicacionAction", () => {
    it("RN-GEN-05 el comentario de una cuenta que no se muestra conserva su texto y su autor sale como Usuario no disponible, sin foto", async () => {
        vi.mocked(prisma.comentarioPublicacion.findMany)
            .mockResolvedValueOnce([comentario(1, perfilEstudiante("DESACTIVADA"))] as never)
            .mockResolvedValueOnce([
                comentario(2, perfilEmpresa("SUSPENDIDA"), { parentId: 1, raizId: 1, autorUsuarioId: 60 }),
                comentario(3, perfilEstudiante("ACTIVA"), { parentId: 1, raizId: 1 }),
            ] as never);

        const { comentarios } = await obtenerComentariosPublicacionAction({ publicacionId: 77 });
        const [raiz] = comentarios;

        expect(raiz.contenido).toBe("Texto 1");
        expect(raiz.autorPerfil).toEqual(MASCARA);
        expect(raiz.respuestas[0].contenido).toBe("Texto 2");
        expect(raiz.respuestas[0].autorPerfil).toEqual(MASCARA);
        expect(raiz.respuestas[1].autorPerfil).toMatchObject({
            noDisponible: false,
            estudiante: { nombre: "Ana", foto_perfil_url: "https://foto.test/ana.png" },
        });
        const textoRaiz = JSON.stringify({ ...raiz, respuestas: [raiz.respuestas[0]] });
        expect(textoRaiz).not.toContain("Ana");
        expect(textoRaiz).not.toContain("foto.test");
        expect(textoRaiz).not.toContain("Empresa Uno");
        expect(textoRaiz).not.toContain("logo.test");
    });

    it("RN-GEN-05 el comentario propio nunca se oculta y no se envía el estado de la cuenta", async () => {
        vi.mocked(prisma.comentarioPublicacion.findMany)
            .mockResolvedValueOnce([comentario(1, perfilEmpresa("PENDIENTE"), { autorUsuarioId: MI_USUARIO_ID })] as never)
            .mockResolvedValueOnce([] as never);

        const { comentarios } = await obtenerComentariosPublicacionAction({ publicacionId: 77 });

        expect(comentarios[0].autorPerfil).toMatchObject({
            noDisponible: false,
            empresa: { id: 2, nombre_comercial: "Empresa Uno", logo_url: "https://logo.test/uno.png" },
        });
        expect(comentarios[0].autorPerfil.empresa).not.toHaveProperty("usuario");
        expect(comentarios[0].autorPerfil.empresa).not.toHaveProperty("estatus_verificacion");
    });
});

describe("obtenerMasRespuestasHiloAction", () => {
    it("RN-GEN-05 las respuestas de cuentas que no se muestran salen como Usuario no disponible", async () => {
        vi.mocked(prisma.comentarioPublicacion.findUnique).mockResolvedValue({
            id: 1, parentId: null, publicacionId: 77,
            publicacion: { autorPerfilId: 9, activa: true, ocultaPorModeracion: false, audiencia: "PUBLICA" },
        } as never);
        vi.mocked(prisma.comentarioPublicacion.findMany).mockResolvedValue([
            comentario(4, perfilEstudiante("BAJA_SOLICITADA"), { parentId: 1, raizId: 1 }),
        ] as never);

        const res = await obtenerMasRespuestasHiloAction({ parentId: 1, publicacionId: 77 });

        expect(res.success).toBe(true);
        expect(res.respuestas[0]).toMatchObject({ contenido: "Texto 4", autorPerfil: MASCARA });
    });
});

describe("crearComentarioAction", () => {
    const publicacion = (autorPerfil: object, cambios: object = {}) => ({
        id: 77, autorPerfilId: 9, creadoPorUsuarioId: 50, activa: true, ocultaPorModeracion: false,
        autorPerfil, empresa: null, ...cambios,
    });

    it.each([
        { caso: "estudiante desactivado", autor: perfilEstudiante("DESACTIVADA") },
        { caso: "estudiante pendiente", autor: perfilEstudiante("PENDIENTE") },
        { caso: "empresa no aprobada", autor: perfilEmpresa("RECHAZADA") },
    ])("RN-GEN-05 no se comenta la publicación de un $caso", async ({ autor }) => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacion(autor) as never);

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" }))
            .toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 no se responde a un comentario de Usuario no disponible", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacion(perfilEstudiante("ACTIVA")) as never);
        vi.mocked(prisma.comentarioPublicacion.findUnique).mockResolvedValue({
            id: 1, raizId: null, parentId: null, publicacionId: 77, autorUsuarioId: 60,
            autorPerfil: perfilEmpresa("SUSPENDIDA"),
        } as never);

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola", parentId: 1 }))
            .toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-EMP-07 una empresa suspendida no comenta (DEC-026, DEC-064)", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: MI_USUARIO_ID, rol: "EMPRESA", empresa: { id: 2, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: new Date() },
        } as never);
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacion(perfilEmpresa("APROBADA")) as never);

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" }))
            .toEqual({ success: false, error: "Tu cuenta está suspendida: mientras tanto no puedes comentar ni dar «me gusta»." });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-EMP-07 una empresa en correcciones sí comenta", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: MI_USUARIO_ID, rol: "EMPRESA", empresa: { id: 2, estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: new Date() },
        } as never);
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacion(perfilEmpresa("APROBADA")) as never);
        vi.mocked(prisma.$transaction).mockResolvedValue(
            comentario(5, perfilEstudiante("ACTIVA"), { autorUsuarioId: MI_USUARIO_ID }) as never,
        );
        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" })).toMatchObject({ success: true });
    });

    it("RN-GEN-05 se comenta la publicación de una cuenta que se muestra", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacion(perfilEmpresa("APROBADA")) as never);
        vi.mocked(prisma.$transaction).mockResolvedValue(
            comentario(5, perfilEstudiante("ACTIVA"), { autorUsuarioId: MI_USUARIO_ID }) as never,
        );

        const res = await crearComentarioAction({ publicacionId: 77, contenido: "Hola" });

        expect(res).toMatchObject({ success: true, comentario: { autorPerfil: { noDisponible: false } } });
    });
});

describe("crearComentarioAction: «Permitir publicar» y avisos", () => {
    const publicacionDe = (autorPerfil: object, empresa: object | null) => ({
        id: 77, autorPerfilId: 9, creadoPorUsuarioId: 50, activa: true, ocultaPorModeracion: false, autorPerfil, empresa,
    });

    it("HZ-69 el estudiante con «Permitir publicar» apagado no comenta, como dice el interruptor", async () => {
        vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
            { perfil: { id: MI_PERFIL_ID, presenciaSocialActiva: false }, tipo: "ESTUDIANTE", entidadId: 3 } as never,
        );

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" }))
            .toEqual({ success: false, error: AVISO_SIN_PRESENCIA_SOCIAL });
        expect(prisma.publicacion.findUnique).not.toHaveBeenCalled();
    });

    it("HZ-69 a la empresa no le aplica: sus reglas son otras (RN-EMP-07)", async () => {
        vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
            { perfil: { id: MI_PERFIL_ID, presenciaSocialActiva: false }, tipo: "EMPRESA", entidadId: 2 } as never,
        );
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(perfilEstudiante("ACTIVA"), null) as never);
        vi.mocked(prisma.$transaction).mockResolvedValue(comentario(5, perfilEmpresa("APROBADA")) as never);

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" })).toMatchObject({ success: true });
    });

    it.each([
        { caso: "de una empresa lleva a su muro", empresa: { estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" } }, enlace: "/empresa/comunidad" },
        { caso: "de un estudiante lleva al suyo", empresa: null, enlace: "/comunidad" },
    ])("HZ-131 el aviso de un comentario en la publicación $caso", async ({ empresa, enlace }) => {
        const autor = empresa ? perfilEmpresa("APROBADA") : perfilEstudiante("ACTIVA");
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(autor, empresa) as never);
        const tx = { comentarioPublicacion: { create: vi.fn(async () => comentario(5, perfilEstudiante("ACTIVA"))) }, publicacion: { update: vi.fn() } };
        vi.mocked(prisma.$transaction).mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);

        expect(await crearComentarioAction({ publicacionId: 77, contenido: "Hola" })).toMatchObject({ success: true });
        expect(crearNotificacion).toHaveBeenCalledWith(tx, expect.objectContaining({ tipo: "COMENTARIO_PUBLICACION", enlace }));
    });
});
