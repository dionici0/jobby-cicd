import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getSession: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { notificacion: { findMany: vi.fn() } } }));

import { GET } from "./route";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

const fecha = new Date("2026-11-04T15:00:00Z");

function notificacion(id: number, empresa: { estatus_verificacion: string }) {
    return {
        id, tipo: "COMENTARIO_PUBLICACION", titulo: "Nuevo comentario en tu publicación",
        mensaje: "Alguien comentó tu publicación.", enlace: "/comunidad", datos: {}, leidaAt: null, createdAt: fecha,
        actorPerfil: {
            id: 30, estudiante: null,
            empresa: { nombre_comercial: "Acme", logo_url: "https://img/acme.png", usuario: { estadoCuenta: "ACTIVA" }, ...empresa },
        },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getSession).mockResolvedValue({ userId: 1 } as never);
});

describe("GET /api/notificaciones/historial", () => {
    it("RN-GEN-05 el actor de una empresa que ya no está aprobada aparece como Usuario no disponible, sin logo", async () => {
        vi.mocked(prisma.notificacion.findMany).mockResolvedValue([
            notificacion(5, { estatus_verificacion: "SUSPENDIDA" }),
            notificacion(6, { estatus_verificacion: "APROBADA" }),
        ] as never);

        const cuerpo = await (await GET(new Request("http://localhost/api/notificaciones/historial"))).json();

        expect(cuerpo.notificaciones.map((n: { actor: unknown }) => n.actor)).toEqual([
            { nombre: USUARIO_NO_DISPONIBLE, avatar: null },
            { nombre: "Acme", avatar: "https://img/acme.png" },
        ]);
        expect(cuerpo.notificaciones[0]).toMatchObject({ titulo: "Nuevo comentario en tu publicación" });
    });
});
