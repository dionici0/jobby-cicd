import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => {
    const tx = { reporte: { create: vi.fn(async () => ({ id: 70, tipoDestino: "PUBLICACION", tipo: "SPAM" })) }, reporteEvidencia: { create: vi.fn() } };
    return {
        tx,
        usuario: vi.fn(), perfil: vi.fn(), limite: vi.fn(),
        reportesAnteriores: vi.fn(), publicacion: vi.fn(), avisarAdmins: vi.fn(),
        transaction: vi.fn(async (fn: (cliente: typeof tx) => Promise<void>) => fn(tx)),
    };
});
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("./helpers", () => ({ obtenerOCrearPerfilComunidad: mocks.perfil }));
vi.mock("@/lib/comunidad/limiteFrecuencia", () => ({ revisarLimiteFrecuencia: mocks.limite }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        reporte: { findMany: mocks.reportesAnteriores },
        publicacion: { findUnique: mocks.publicacion },
        $transaction: mocks.transaction,
    },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/comunidad/avisosModeracion", () => ({ avisarReporteALosAdmins: mocks.avisarAdmins, advertirAlAutor: vi.fn() }));

import { crearReporteAction } from "./moderacion";

const REPETIDO = "Ya reportaste esto y está en revisión. No hace falta enviarlo otra vez.";
const reportarPublicacion = () => crearReporteAction({ tipoDestino: "PUBLICACION", targetId: 77, tipo: "SPAM", motivo: null });

beforeEach(() => {
    vi.clearAllMocks();
    mocks.usuario.mockResolvedValue({ id: 40 });
    mocks.perfil.mockResolvedValue({ perfil: { id: 5 } });
    mocks.limite.mockResolvedValue({ permitido: true });
    mocks.reportesAnteriores.mockResolvedValue([]);
    mocks.publicacion.mockResolvedValue({
        id: 77, contenido: "Compra seguidores", version: 1, createdAt: new Date(), empresaId: null, empresa: null,
        vacanteId: null, vacante: null, autorPerfil: { estudiante: { nombre: "Ana", apellidoPaterno: "Paz" } },
    });
});

describe("reportes repetidos (HZ-69)", () => {
    it("HZ-69 la clave la arma el servidor con qué se reporta y quién lo reporta, sin la hora", async () => {
        expect(await reportarPublicacion()).toMatchObject({ success: true });

        expect(mocks.reportesAnteriores).toHaveBeenCalledWith({
            where: { claveDeduplicacion: { startsWith: "reporte:PUBLICACION:77:40:" } }, select: { estatus: true },
        });
        expect(mocks.tx.reporte.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ claveDeduplicacion: "reporte:PUBLICACION:77:40:1", denuncianteUsuarioId: 40 }),
        });
    });

    it.each(["PENDIENTE", "EN_REVISION"])("HZ-69 con un reporte suyo %s no se guarda otro, ni gasta su límite", async (estatus) => {
        mocks.reportesAnteriores.mockResolvedValue([{ estatus }]);

        expect(await reportarPublicacion()).toEqual({ success: true, mensaje: REPETIDO });
        expect(mocks.limite).not.toHaveBeenCalled();
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it("HZ-69 si el admin ya resolvió su reporte, puede volver a reportarlo y el nuevo lleva el siguiente número", async () => {
        mocks.reportesAnteriores.mockResolvedValue([{ estatus: "DESCARTADO" }, { estatus: "RESUELTO_SANCIONADO" }]);

        expect(await reportarPublicacion()).toMatchObject({ success: true, mensaje: expect.stringContaining("Reporte recibido") });
        expect(mocks.tx.reporte.create).toHaveBeenCalledWith({
            data: expect.objectContaining({ claveDeduplicacion: "reporte:PUBLICACION:77:40:3" }),
        });
    });

    it("HZ-69 dos envíos a la vez: el que choca con la clave del primero recibe el mismo aviso", async () => {
        mocks.transaction.mockRejectedValueOnce(
            new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "6" }),
        );

        expect(await reportarPublicacion()).toEqual({ success: true, mensaje: REPETIDO });
    });

    it("HZ-45 con 5 reportes en el último minuto espera antes de mandar otro", async () => {
        mocks.limite.mockResolvedValue({ permitido: false, reintentarEnSegundos: 42 });

        expect(await reportarPublicacion()).toEqual({ error: "Enviaste muchos reportes seguidos. Intenta en 42s." });
        expect(mocks.limite).toHaveBeenCalledWith(40, "reporte");
        expect(mocks.publicacion).not.toHaveBeenCalled();
    });
});

describe("aviso a los admins (DEC-096, RN-NOT-05)", () => {
    it("DEC-096 el reporte nuevo llega a la campana de los admins en la misma transacción que lo guarda", async () => {
        await reportarPublicacion();

        expect(mocks.avisarAdmins).toHaveBeenCalledExactlyOnceWith(mocks.tx, { id: 70, tipoDestino: "PUBLICACION", tipo: "SPAM" });
    });

    it("DEC-096 un reporte repetido no vuelve a avisar", async () => {
        mocks.reportesAnteriores.mockResolvedValue([{ estatus: "PENDIENTE" }]);

        await reportarPublicacion();

        expect(mocks.avisarAdmins).not.toHaveBeenCalled();
    });
});
