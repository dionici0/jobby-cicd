import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        bloqueo: { findMany: vi.fn() },
        seguimiento: { findMany: vi.fn() },
        publicacion: { findMany: vi.fn(), findUnique: vi.fn() },
        $transaction: vi.fn(),
    },
}));
vi.mock("./helpers", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./helpers")>()),
    obtenerOCrearPerfilComunidad: vi.fn(),
}));
vi.mock("@/lib/comunidad/limiteFrecuencia", () => ({ revisarLimiteFrecuencia: vi.fn(async () => ({ permitido: true })) }));
vi.mock("@/lib/notificaciones/crearNotificacion", () => ({ crearNotificacion: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/cuentas/bitacora", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/cuentas/bitacora")>()),
    registrarEnBitacora: vi.fn(),
}));

import {
    compartirPublicacionAction, establecerReaccionAction, obtenerMuroComunidadAction, retirarPublicacionAction,
} from "./publicaciones";
import { PUBLICACION_DE_AUTOR_VISIBLE, obtenerOCrearPerfilComunidad } from "./helpers";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE, USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";
import { revalidatePath } from "next/cache";
import { encodeId } from "@/lib/hash";
import { registrarEnBitacora } from "@/lib/cuentas/bitacora";

const MI_PERFIL_ID = 5;
const usuarioEstudiante = { id: 40, rol: "ESTUDIANTE", estudiante: { id: 3, carreraId: 1 }, empresa: null };
const publicacionDe = (autorPerfil: object, cambios: object = {}) => ({
    id: 77, activa: true, ocultaPorModeracion: false, autorPerfilId: 9, creadoPorUsuarioId: 50,
    autorPerfil, empresa: null, ...cambios,
});
const estudianteCon = (estadoCuenta: string) => ({ estudiante: { usuario: { estadoCuenta } }, empresa: null });
const empresaCon = (estatus_verificacion: string) => ({
    estudiante: null, empresa: { estatus_verificacion, usuario: { estadoCuenta: "ACTIVA" } },
});

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioEstudiante as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: MI_PERFIL_ID }, tipo: "ESTUDIANTE", entidadId: 3 } as never,
    );
    vi.mocked(prisma.bloqueo.findMany).mockResolvedValue([]);
    vi.mocked(prisma.publicacion.findMany).mockResolvedValue([]);
});

describe("obtenerMuroComunidadAction", () => {
    it("RN-GEN-05 solo pide publicaciones de autores que se muestran, y siempre las propias", async () => {
        await obtenerMuroComunidadAction();

        const { where } = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0]!;
        expect(where).toMatchObject({
            AND: [{ OR: [{ autorPerfilId: MI_PERFIL_ID }, PUBLICACION_DE_AUTOR_VISIBLE] }],
        });
        expect(PUBLICACION_DE_AUTOR_VISIBLE).toEqual({
            autorPerfil: { OR: [{ estudiante: { usuario: { estadoCuenta: "ACTIVA" } } }, { empresa: { usuario: { estadoCuenta: "ACTIVA" }, estatus_verificacion: "APROBADA" } }] },
            OR: [{ empresaId: null }, { empresa: { usuario: { estadoCuenta: "ACTIVA" }, estatus_verificacion: "APROBADA" } }],
        });
    });

    it("DEC-090 con las acreditaciones apagadas no pide las tarjetas de logro ya publicadas", async () => {
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", undefined);

        await obtenerMuroComunidadAction();

        const { where } = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0]!;
        expect(where?.AND).toContainEqual({ experienciaId: null });
        vi.unstubAllEnvs();
    });

    it("RN-GEN-05 sin sesión también oculta las publicaciones de cuentas que no se muestran", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(null);

        await obtenerMuroComunidadAction();

        const { where } = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0]!;
        expect(where).toMatchObject({ audiencia: "PUBLICA", AND: [PUBLICACION_DE_AUTOR_VISIBLE] });
    });

    it("RN-GEN-05 en una tarjeta de logro la empresa que no se muestra sale como Usuario no disponible, sin logo ni enlace", async () => {
        vi.mocked(prisma.publicacion.findMany).mockResolvedValue([{
            id: 1, contenido: "Terminé mi estadía", audiencia: "COMUNIDAD_JOBY", createdAt: new Date(),
            autorPerfilId: 9, empresa: null, autorPerfil: { estudiante: null }, vacante: null,
            conteoReacciones: 0, conteoComentarios: 0, reacciones: [],
            experiencia: {
                id: 8, puestoFuncion: "Desarrollo", tipo: "ESTADIA_PRACTICAS", fechaInicio: new Date(),
                empresaNombreExterno: null, competenciasAcreditadas: [], comentarioEmpresa: "Buen trabajo",
                empresa: {
                    id: 2, nombre_comercial: "Empresa Oculta", logo_url: "https://logo.test/x.png",
                    estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "DESACTIVADA" },
                },
                estudiante: {
                    id: 3, nombre: "Ana", apellidoPaterno: "Paz", apellidoMaterno: null, foto_perfil_url: null,
                    carrera: { nombre: "TI" }, usuario: { estadoCuenta: "ACTIVA" },
                },
            },
        }] as never);

        const res = await obtenerMuroComunidadAction();
        const logro = res.publicaciones![0].experiencia!;

        expect(logro.empresa).toBeNull();
        expect(logro.empresaNombreExterno).toBe(USUARIO_NO_DISPONIBLE);
        expect(logro.comentarioEmpresa).toBe("Buen trabajo");
        expect(logro.estudiante).toEqual({
            id: 3, nombre: "Ana", apellidoPaterno: "Paz", apellidoMaterno: null, foto_perfil_url: null,
            carrera: { nombre: "TI" },
        });
        expect(JSON.stringify(logro)).not.toContain("Empresa Oculta");
        expect(JSON.stringify(logro)).not.toContain("logo.test");
    });

    it("HZ-69 la pestaña «Empresas» pide solo lo que publican las empresas", async () => {
        await obtenerMuroComunidadAction({ filtro: "EMPRESAS" });

        const { where } = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0]!;
        expect(where).toMatchObject({ empresaId: { not: null } });
    });

    it("HZ-69 «Todas» no filtra por autor", async () => {
        await obtenerMuroComunidadAction({ filtro: "TODO" });

        const { where } = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0]!;
        expect(where).not.toHaveProperty("empresaId");
    });

    it.each([
        { caso: "compartió su perfil", perfil_publico: true, enlace: true },
        { caso: "no compartió su perfil", perfil_publico: false, enlace: false },
    ])("RN-GEN-03 (HZ-76) el autor estudiante que $caso lleva el enlace firmado: $enlace", async ({ perfil_publico, enlace }) => {
        const { enlacePerfilPublico } = await import("@/lib/perfilPublico/enlace");
        vi.mocked(prisma.publicacion.findMany).mockResolvedValue([{
            id: 1, contenido: "Hola", audiencia: "PUBLICA", createdAt: new Date(), autorPerfilId: 9, empresa: null,
            vacante: null, experiencia: null, conteoReacciones: 0, conteoComentarios: 0, reacciones: [],
            autorPerfil: { estudiante: { id: 3, nombre: "Ana", apellidoPaterno: "Paz", foto_perfil_url: null, carrera: { nombre: "TI" }, perfil_publico } },
        }] as never);

        const res = await obtenerMuroComunidadAction();
        const autor = res.publicaciones![0].autorEstudiante!;

        expect(autor.enlacePerfil).toBe(enlace ? enlacePerfilPublico(3) : null);
        expect(autor).not.toHaveProperty("perfil_publico");
        const consulta = vi.mocked(prisma.publicacion.findMany).mock.calls[0][0] as { include: { autorPerfil: { include: { estudiante: { select: object } } } } };
        expect(consulta.include.autorPerfil.include.estudiante.select).toMatchObject({ perfil_publico: true });
    });
});

describe("interacciones con una publicación", () => {
    it.each([
        { caso: "estudiante desactivado", autor: estudianteCon("DESACTIVADA") },
        { caso: "estudiante con baja solicitada", autor: estudianteCon("BAJA_SOLICITADA") },
        { caso: "empresa no aprobada", autor: empresaCon("SUSPENDIDA") },
    ])("RN-GEN-05 no se reacciona ni se comparte la publicación de un $caso", async ({ autor }) => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(autor) as never);

        expect(await establecerReaccionAction({ publicacionId: 77, meGusta: true }))
            .toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(await compartirPublicacionAction({ publicacionId: 77, plataforma: "LINK_COPIADO" }))
            .toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-EMP-07 una empresa suspendida no da «me gusta», pero sí puede quitarlo (DEC-026, DEC-064)", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({
            id: 70, rol: "EMPRESA", estudiante: null, empresa: { id: 2, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: new Date() },
        } as never);
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(estudianteCon("ACTIVA")) as never);
        vi.mocked(prisma.$transaction).mockResolvedValue(0 as never);

        expect(await establecerReaccionAction({ publicacionId: 77, meGusta: true }))
            .toEqual({ error: "Tu cuenta está suspendida: mientras tanto no puedes comentar ni dar «me gusta»." });
        expect(prisma.$transaction).not.toHaveBeenCalled();
        expect(await establecerReaccionAction({ publicacionId: 77, meGusta: false })).toMatchObject({ success: true });
    });

    it("RN-GEN-05 quitar la reacción a la publicación de una cuenta oculta sí se puede", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(estudianteCon("DESACTIVADA")) as never);
        vi.mocked(prisma.$transaction).mockResolvedValue(0 as never);

        expect(await establecerReaccionAction({ publicacionId: 77, meGusta: false })).toMatchObject({ success: true });
        expect(prisma.$transaction).toHaveBeenCalled();
    });

    it("RN-GEN-05 la publicación propia nunca se bloquea", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(
            publicacionDe(empresaCon("PENDIENTE"), { autorPerfilId: MI_PERFIL_ID }) as never,
        );
        vi.mocked(prisma.$transaction).mockResolvedValue(1 as never);

        expect(await establecerReaccionAction({ publicacionId: 77, meGusta: true })).toMatchObject({ success: true });
        expect(prisma.$transaction).toHaveBeenCalled();
    });
});

describe("avisos de una publicación", () => {
    const empresaAprobada = { estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" } };
    const tx = { compartidoPublicacion: { create: vi.fn() }, publicacion: { update: vi.fn() } };

    beforeEach(() => {
        vi.mocked(prisma.$transaction).mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);
    });

    it.each([
        { caso: "de una empresa lleva a su muro", empresa: empresaAprobada, enlace: "/empresa/comunidad" },
        { caso: "de un estudiante lleva al suyo", empresa: null, enlace: "/comunidad" },
    ])("HZ-131 el aviso de la publicación $caso", async ({ empresa, enlace }) => {
        const autor = empresa ? { estudiante: null, empresa } : estudianteCon("ACTIVA");
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionDe(autor, { empresa }) as never);

        expect(await compartirPublicacionAction({ publicacionId: 77, plataforma: "LINK_COPIADO" })).toEqual({ success: true });
        expect(crearNotificacion).toHaveBeenCalledWith(tx, expect.objectContaining({ usuarioId: 50, enlace }));
    });
});

describe("retirarPublicacionAction", () => {
    const tx = { publicacion: { update: vi.fn() }, experienciaEstudiante: { update: vi.fn() } };
    const publicacionEstudiante = (cambios: object = {}) => ({
        id: 77, activa: true, empresaId: null, experienciaId: null, autorPerfil: { estudianteId: 3 }, ...cambios,
    });

    beforeEach(() => {
        vi.mocked(prisma.$transaction).mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);
    });

    it("HZ-69 el estudiante retira su propia publicación, como ofrece su botón del muro", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante() as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toMatchObject({ success: true });
        expect(tx.publicacion.update).toHaveBeenCalledWith({
            where: { id: 77 }, data: expect.objectContaining({ activa: false, motivoRetirada: "Retirada por el autor" }),
        });
        expect(tx.experienciaEstudiante.update).not.toHaveBeenCalled();
        expect(revalidatePath).toHaveBeenCalledWith("/comunidad");
        expect(revalidatePath).toHaveBeenCalledWith("/empresa/comunidad");
    });

    it("HZ-69 un estudiante no retira la publicación de otro", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante({ autorPerfil: { estudianteId: 99 } }) as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toEqual({ error: "No tienes permisos para retirar esta publicación." });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("HZ-69 un estudiante no retira la publicación de una empresa", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante({ empresaId: 2, autorPerfil: { estudianteId: null } }) as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toEqual({ error: "No tienes permisos para retirar esta publicación." });
    });

    it("HZ-69 al retirar una tarjeta de logro, su experiencia deja de marcarse como compartida", async () => {
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante({ experienciaId: 8 }) as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toMatchObject({ success: true });
        expect(tx.experienciaEstudiante.update).toHaveBeenCalledWith({ where: { id: 8 }, data: { compartidaEnMuro: false } });
        expect(revalidatePath).toHaveBeenCalledWith("/perfil");
    });

    it("HZ-69 si un admin retira una tarjeta de logro, sigue marcada como compartida: no se ofrece volver a publicarla", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 1, rol: "ADMIN", estudiante: null, empresa: null, admin: { id: 11 } } as never);
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante({ experienciaId: 8 }) as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toMatchObject({ success: true });
        expect(tx.publicacion.update).toHaveBeenCalled();
        expect(tx.experienciaEstudiante.update).not.toHaveBeenCalled();
        expect(registrarEnBitacora).toHaveBeenCalledWith(tx, expect.objectContaining({ motivo: "Retirada por administración" }));
    });

    it("HZ-130 la empresa retira la suya y se recarga su perfil público con el id cifrado de su dirección", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 70, rol: "EMPRESA", estudiante: null, empresa: { id: 2 } } as never);
        vi.mocked(prisma.publicacion.findUnique).mockResolvedValue(publicacionEstudiante({ empresaId: 2, autorPerfil: { estudianteId: null } }) as never);

        expect(await retirarPublicacionAction({ publicacionId: 77 })).toMatchObject({ success: true });
        expect(revalidatePath).toHaveBeenCalledWith(`/perfil-publico-empresa/${encodeId(2)}`);
        expect(revalidatePath).not.toHaveBeenCalledWith("/perfil-publico-empresa/2");
    });
});

describe("obtenerMuroComunidadAction: paginación (HZ-138)", () => {
    it("el cursor es la última publicación que sí se devuelve, así la página siguiente no se salta ninguna", async () => {
        const publicacion = (id: number) => ({
            id, contenido: `Publicación ${id}`, audiencia: "COMUNIDAD_JOBY", createdAt: new Date(), autorPerfilId: MI_PERFIL_ID,
            empresa: null, autorPerfil: { estudiante: null, empresa: null }, vacante: null, experiencia: null,
            conteoReacciones: 0, conteoComentarios: 0, reacciones: [],
        });
        vi.mocked(prisma.publicacion.findMany).mockResolvedValue([1, 2, 3].map(publicacion) as never);

        const resultado = await obtenerMuroComunidadAction({ limite: 2 });

        expect(resultado.publicaciones?.map((p) => p.id)).toEqual([1, 2]);
        expect(resultado.siguienteCursor).toBe(2);
    });
});
