import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/notificaciones/postulacionesNuevas", () => ({ contarPostulacionesSinAbrir: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: vi.fn() },
        bandejaEstado: { upsert: vi.fn() },
        notificacion: { count: vi.fn(), findMany: vi.fn() },
    },
}));

import { GET } from "./route";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { contarPostulacionesSinAbrir } from "@/lib/notificaciones/postulacionesNuevas";

// Los interruptores que apaga una prueba no deben quedar apagados para las siguientes
afterEach(() => {
    vi.unstubAllEnvs();
});

const fecha = new Date("2026-11-04T15:00:00Z");

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ userId: 1 } as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1 } as never);
    vi.mocked(prisma.bandejaEstado.upsert).mockResolvedValue({ revision: BigInt(3) } as never);
    vi.mocked(prisma.notificacion.count).mockResolvedValue(1);
    vi.mocked(prisma.notificacion.findMany).mockResolvedValue([]);
});

describe("GET /api/notificaciones/bandeja", () => {
    it("RN-GEN-05 la notificación de una cuenta oculta se conserva con el actor como Usuario no disponible", async () => {
        vi.mocked(prisma.notificacion.findMany).mockResolvedValue([{
            id: 5, tipo: "REACCION_PUBLICACION", titulo: "Nueva reacción en tu publicación",
            mensaje: "Alguien reaccionó a tu publicación.", enlace: "/comunidad", datos: {}, leidaAt: null, createdAt: fecha,
            actorPerfil: {
                id: 20, empresa: null,
                estudiante: { nombre: "Ana", apellidoPaterno: "Pérez", foto_perfil_url: "https://img/ana.png", usuario: { estadoCuenta: "DESACTIVADA" } },
            },
        }] as never);

        const cuerpo = await (await GET()).json();

        expect(cuerpo.recientes).toHaveLength(1);
        expect(cuerpo.recientes[0]).toMatchObject({
            id: 5, titulo: "Nueva reacción en tu publicación", enlace: "/comunidad",
            actor: { nombre: USUARIO_NO_DISPONIBLE, avatar: null },
        });
    });
});

describe("GET /api/notificaciones/bandeja · postulaciones nuevas (RN-NOT-02, RN-NOT-08, DEC-068, KAN-43)", () => {
    const nuevas = { total: 3, totalVacantes: 1, vacantes: [{ titulo: "Chef", total: 3, enlace: "/empresa/candidatos/abc123" }] };

    it("RN-NOT-08 a una empresa que puede ver a sus candidatos le cuenta las postulaciones sin abrir", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1, empresa: { id: 19, estatus_verificacion: "APROBADA", primeraAprobacionAt: fecha } } as never);
        vi.mocked(contarPostulacionesSinAbrir).mockResolvedValue(nuevas);
        const cuerpo = await (await GET()).json();
        expect(contarPostulacionesSinAbrir).toHaveBeenCalledExactlyOnceWith(19);
        expect(cuerpo.postulacionesNuevas).toEqual(nuevas);
        expect(cuerpo.noLeidas).toBe(1);
    });

    it("RN-EMP-07 a una empresa suspendida no le cuenta sus candidatos", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1, empresa: { id: 19, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: fecha } } as never);
        const cuerpo = await (await GET()).json();
        expect(contarPostulacionesSinAbrir).not.toHaveBeenCalled();
        expect(cuerpo).not.toHaveProperty("postulacionesNuevas");
    });

    it("RN-NOT-02 a una empresa en revisión tras sus correcciones no le cuenta postulaciones: abrirlas no las marca «Vista»", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1, empresa: { id: 19, estatus_verificacion: "PENDIENTE", primeraAprobacionAt: fecha } } as never);
        const cuerpo = await (await GET()).json();
        expect(contarPostulacionesSinAbrir).not.toHaveBeenCalled();
        expect(cuerpo).not.toHaveProperty("postulacionesNuevas");
    });

    it("RN-NOT-08 al estudiante y al admin no les agrega postulaciones", async () => {
        vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1, empresa: null } as never);
        const cuerpo = await (await GET()).json();
        expect(contarPostulacionesSinAbrir).not.toHaveBeenCalled();
        expect(cuerpo).not.toHaveProperty("postulacionesNuevas");
    });
});

describe("GET /api/notificaciones/bandeja · comunidad apagada (RN-GEN-01, PM 2026-11-24)", () => {
    it("RN-GEN-01 con la comunidad apagada no lista ni cuenta sus avisos; encendida, sí, salvo las solicitudes de seguimiento (DEC-097)", async () => {
        const deComunidad = { tipo: { notIn: expect.arrayContaining(["REACCION_PUBLICACION", "SOLICITUD_SEGUIMIENTO", "COMPARTO_PUBLICACION"]) } };
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        await GET();
        expect(prisma.notificacion.count).toHaveBeenCalledWith({ where: { usuarioId: 1, leidaAt: null, ...deComunidad } });
        expect(vi.mocked(prisma.notificacion.findMany).mock.calls[0][0]).toMatchObject({ where: { usuarioId: 1, ...deComunidad } });

        vi.clearAllMocks();
        vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 1 } as never);
        vi.mocked(prisma.bandejaEstado.upsert).mockResolvedValue({ revision: BigInt(3) } as never);
        vi.mocked(prisma.notificacion.findMany).mockResolvedValue([]);
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "true");
        await GET();
        expect(prisma.notificacion.count).toHaveBeenCalledWith({
            where: { usuarioId: 1, leidaAt: null, tipo: { notIn: ["SOLICITUD_SEGUIMIENTO", "SOLICITUD_SEGUIMIENTO_ACEPTADA"] } },
        });
        vi.unstubAllEnvs();
    });
});
