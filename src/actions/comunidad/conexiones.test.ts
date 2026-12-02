import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        perfilComunidad: { findUnique: vi.fn(), findMany: vi.fn() },
        conexionEstudiante: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    },
}));
vi.mock("./helpers", async (importOriginal) => ({
    ...(await importOriginal<typeof import("./helpers")>()),
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
    obtenerConexionesAction, obtenerSugerenciasConexionesAction, responderSolicitudConexionAction,
    solicitarConexionAction,
} from "./conexiones";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "./helpers";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE, ESTUDIANTE_VISIBLE, PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";

const MI_PERFIL_ID = 5;
const estudianteCon = (estadoCuenta: string) => ({ usuario: { estadoCuenta } });

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue({ id: 40, estudiante: { id: 3, carreraId: 1 } } as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: MI_PERFIL_ID }, tipo: "ESTUDIANTE", entidadId: 3 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
    vi.mocked(prisma.conexionEstudiante.findMany).mockResolvedValue([]);
    vi.mocked(prisma.perfilComunidad.findMany).mockResolvedValue([]);
});

describe("solicitarConexionAction", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"])(
        "RN-GEN-05 no se conecta con un estudiante %s", async (estadoCuenta) => {
            vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue({
                id: 9, estudianteId: 3, presenciaSocialActiva: true, estudiante: estudianteCon(estadoCuenta),
            } as never);

            expect(await solicitarConexionAction({ receptorPerfilId: 9 }))
                .toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
            expect(prisma.conexionEstudiante.create).not.toHaveBeenCalled();
        });
});

describe("responderSolicitudConexionAction", () => {
    const solicitud = {
        id: 21, solicitantePerfilId: 9, receptorPerfilId: MI_PERFIL_ID, estatus: "PENDIENTE",
        solicitante: { estudiante: estudianteCon("DESACTIVADA") },
    };

    it("RN-GEN-05 no se acepta la conexión de una cuenta que no se muestra", async () => {
        vi.mocked(prisma.conexionEstudiante.findUnique).mockResolvedValue(solicitud as never);

        expect(await responderSolicitudConexionAction({ conexionId: 21, respuesta: "ACEPTAR" }))
            .toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.conexionEstudiante.update).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 rechazar la conexión de una cuenta que no se muestra sí se puede", async () => {
        vi.mocked(prisma.conexionEstudiante.findUnique).mockResolvedValue(solicitud as never);

        expect(await responderSolicitudConexionAction({ conexionId: 21, respuesta: "RECHAZAR" }))
            .toMatchObject({ success: true, estatus: "RECHAZADA" });
    });
});

describe("listas de la red", () => {
    it("RN-GEN-05 conexiones, recibidas y enviadas solo traen contrapartes que se muestran", async () => {
        await obtenerConexionesAction();

        const [aceptadas, recibidas, enviadas] = vi.mocked(prisma.conexionEstudiante.findMany).mock.calls
            .map(([args]) => args!.where);
        expect(aceptadas).toEqual({
            OR: [
                { solicitantePerfilId: MI_PERFIL_ID, estatus: "ACEPTADA", receptor: PERFIL_VISIBLE },
                { receptorPerfilId: MI_PERFIL_ID, estatus: "ACEPTADA", solicitante: PERFIL_VISIBLE },
            ],
        });
        expect(recibidas).toMatchObject({ receptorPerfilId: MI_PERFIL_ID, solicitante: PERFIL_VISIBLE });
        expect(enviadas).toMatchObject({ solicitantePerfilId: MI_PERFIL_ID, receptor: PERFIL_VISIBLE });
    });

    it("RN-GEN-05 las sugerencias solo traen compañeros que se muestran", async () => {
        await obtenerSugerenciasConexionesAction();

        const { where } = vi.mocked(prisma.perfilComunidad.findMany).mock.calls[0][0]!;
        expect(where).toMatchObject({ estudiante: { carreraId: 1, ...ESTUDIANTE_VISIBLE } });
    });
});
