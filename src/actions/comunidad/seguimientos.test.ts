import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        perfilComunidad: { findUnique: vi.fn() },
        seguimiento: { upsert: vi.fn(), deleteMany: vi.fn(), count: vi.fn(), findUnique: vi.fn() },
        solicitudSeguimiento: { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() },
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

import { establecerSeguimientoAction } from "./seguimientos";
import {
    enviarSolicitudSeguimientoAction, obtenerSolicitudesSeguimientoRecibidasAction,
    responderSolicitudSeguimientoAction,
} from "./solicitudesSeguimiento";
import { obtenerMiPerfilComunidadAction } from "./perfil";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "./helpers";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE, PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";
import { crearNotificacion } from "@/lib/notificaciones/crearNotificacion";
import { revalidatePath } from "next/cache";
import { encodeId } from "@/lib/hash";
import { urlPerfilPublico } from "@/lib/perfilPublico/enlace";

// Cubre seguimientos.ts, solicitudesSeguimiento.ts y los conteos de perfil.ts.
const MI_PERFIL_ID = 5;
const estudianteCon = (estadoCuenta: string) => ({
    id: 9, empresaId: null, estudiante: { usuario: { estadoCuenta } }, empresa: null,
});
const empresaCon = (estatus_verificacion: string, estadoCuenta = "ACTIVA") => ({
    id: 10, empresaId: 2, estudiante: null, empresa: { estatus_verificacion, usuario: { estadoCuenta } },
});
const ocultos = [
    { caso: "estudiante desactivado", perfil: estudianteCon("DESACTIVADA") },
    { caso: "estudiante con baja solicitada", perfil: estudianteCon("BAJA_SOLICITADA") },
    { caso: "empresa desactivada", perfil: empresaCon("APROBADA", "DESACTIVADA") },
    { caso: "empresa no aprobada", perfil: empresaCon("PENDIENTE") },
];

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 40, estudiante: { id: 3 } } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue({
        perfil: { id: MI_PERFIL_ID, presenciaSocialActiva: true }, tipo: "ESTUDIANTE", entidadId: 3,
    } as never);
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
    vi.mocked(prisma.seguimiento.count).mockResolvedValue(0);
});

describe("establecerSeguimientoAction", () => {
    it.each(ocultos)("RN-GEN-05 no se sigue a un $caso", async ({ perfil }) => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(perfil as never);

        expect(await establecerSeguimientoAction({ destinoPerfilId: perfil.id, seguir: true }))
            .toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.seguimiento.upsert).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 dejar de seguir a una cuenta que ya no se muestra sí se puede", async () => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(estudianteCon("DESACTIVADA") as never);

        expect(await establecerSeguimientoAction({ destinoPerfilId: 9, seguir: false })).toMatchObject({ success: true });
        expect(prisma.seguimiento.deleteMany).toHaveBeenCalled();
    });

    it("RN-GEN-05 el conteo de seguidores solo cuenta perfiles que se muestran y a quien mira", async () => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(empresaCon("APROBADA") as never);

        expect(await establecerSeguimientoAction({ destinoPerfilId: 10, seguir: true })).toMatchObject({ success: true });
        expect(prisma.seguimiento.count).toHaveBeenCalledWith({
            where: { seguidoPerfilId: 10, seguidor: { OR: [{ id: MI_PERFIL_ID }, PERFIL_VISIBLE] } },
        });
    });
});

describe("solicitudes de seguimiento", () => {
    it.each(ocultos)("RN-GEN-05 no se pide seguir a un $caso", async ({ perfil }) => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(perfil as never);

        expect(await enviarSolicitudSeguimientoAction({ receptorPerfilId: perfil.id }))
            .toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.solicitudSeguimiento.upsert).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 no se acepta la solicitud de una cuenta que no se muestra", async () => {
        vi.mocked(prisma.solicitudSeguimiento.findUnique).mockResolvedValue({
            id: 31, receptorPerfilId: MI_PERFIL_ID, solicitantePerfilId: 9, estatus: "PENDIENTE",
            solicitante: estudianteCon("DESACTIVADA"),
        } as never);

        expect(await responderSolicitudSeguimientoAction({ solicitudId: 31, aceptar: true }))
            .toEqual({ error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 las solicitudes recibidas no traen solicitantes que no se muestran", async () => {
        vi.mocked(prisma.solicitudSeguimiento.findMany).mockResolvedValue([]);

        await obtenerSolicitudesSeguimientoRecibidasAction();

        const { where } = vi.mocked(prisma.solicitudSeguimiento.findMany).mock.calls[0][0]!;
        expect(where).toEqual({ receptorPerfilId: MI_PERFIL_ID, estatus: "PENDIENTE", solicitante: PERFIL_VISIBLE });
    });
});

describe("obtenerMiPerfilComunidadAction", () => {
    it("RN-GEN-05 los conteos de seguidores y seguidos solo cuentan cuentas que se muestran", async () => {
        await obtenerMiPerfilComunidadAction();

        expect(prisma.seguimiento.count).toHaveBeenCalledWith({
            where: { seguidoPerfilId: MI_PERFIL_ID, seguidor: PERFIL_VISIBLE },
        });
        expect(prisma.seguimiento.count).toHaveBeenCalledWith({
            where: { seguidorPerfilId: MI_PERFIL_ID, seguido: PERFIL_VISIBLE },
        });
    });
});

describe("seguir a una empresa (HZ-130)", () => {
    it("HZ-130 recarga el perfil público de la empresa con el id cifrado de su dirección", async () => {
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue(empresaCon("APROBADA") as never);

        expect(await establecerSeguimientoAction({ destinoPerfilId: 10, seguir: true })).toMatchObject({ success: true });
        expect(revalidatePath).toHaveBeenCalledWith(`/perfil-publico-empresa/${encodeId(2)}`);
        expect(revalidatePath).not.toHaveBeenCalledWith("/perfil-publico-empresa/2");
    });
});

describe("aviso de una solicitud de seguimiento (HZ-106)", () => {
    const tx = {};

    beforeEach(() => {
        vi.mocked(prisma.perfilComunidad.findUnique)
            .mockResolvedValueOnce(estudianteCon("ACTIVA") as never)
            .mockResolvedValueOnce({ estudiante: { usuarioId: 60 }, empresa: null } as never);
        vi.mocked(prisma.seguimiento.findUnique).mockResolvedValue(null);
        vi.mocked(prisma.solicitudSeguimiento.upsert).mockResolvedValue({ id: 31 } as never);
        vi.mocked(prisma.$transaction).mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);
    });

    it("HZ-106 lleva al perfil público de quien la manda, donde están «Aceptar» y «Rechazar»", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 40, estudiante: { id: 3, perfil_publico: true } } as never);

        expect(await enviarSolicitudSeguimientoAction({ receptorPerfilId: 9 })).toMatchObject({ success: true });
        expect(crearNotificacion).toHaveBeenCalledWith(tx, expect.objectContaining({
            usuarioId: 60, tipo: "SOLICITUD_SEGUIMIENTO", enlace: urlPerfilPublico(3),
        }));
        expect(revalidatePath).not.toHaveBeenCalledWith(expect.stringMatching(/^\/p\//));
    });

    it("HZ-106 si no compartió su perfil, el aviso va sin enlace (antes llevaba a una página que no existe)", async () => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 40, estudiante: { id: 3, perfil_publico: false } } as never);

        await enviarSolicitudSeguimientoAction({ receptorPerfilId: 9 });
        expect(crearNotificacion).toHaveBeenCalledWith(tx, expect.objectContaining({ enlace: undefined }));
    });
});
