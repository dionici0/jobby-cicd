import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/actions/comunidad/helpers", () => ({
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/actions/chat/mensajes", () => ({ invalidarCacheBandeja: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        postulacion: { findUnique: vi.fn() },
        vacante: { findFirst: vi.fn() },
        perfilComunidad: { findUnique: vi.fn(), create: vi.fn() },
        solicitudContacto: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
        conversacion: { findFirst: vi.fn() },
        $transaction: vi.fn(),
    },
}));
vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    unstable_cache: (fn: unknown) => fn,
}));
vi.mock("@/lib/chatPubSub", () => ({ emitirEventoPerfil: vi.fn() }));

import {
    enviarInvitacionConversarAction, obtenerSolicitudesContactoAction, responderInvitacionAction,
} from "./solicitudes";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { prisma } from "@/lib/prisma";
import { AVISO_CUENTA_NO_DISPONIBLE, PERFIL_VISIBLE } from "@/lib/cuentas/visibilidad";

const empresaAprobada = { id: 5, estatus_verificacion: "APROBADA", nombre_comercial: "Acme" };
const usuarioEmpresa = { id: 1, rol: "EMPRESA", estudiante: null, empresa: empresaAprobada };
const usuarioEstudiante = { id: 2, rol: "ESTUDIANTE", estudiante: { id: 7 }, empresa: null };
const MENSAJE = "Hola, nos interesa tu perfil";

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioEmpresa as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: 10 }, tipo: "EMPRESA", entidadId: 5 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
    vi.mocked(prisma.solicitudContacto.findMany).mockResolvedValue([]);
});

describe("invitaciones de la bandeja", () => {
    it("RN-GEN-05 no aparecen las invitaciones con una cuenta que ya no se muestra", async () => {
        await obtenerSolicitudesContactoAction();

        const [recibidas, enviadas] = vi.mocked(prisma.solicitudContacto.findMany).mock.calls.map(([args]) => args?.where);
        expect(recibidas).toMatchObject({ receptorPerfilId: 10, estatus: "PENDIENTE", emisorPerfil: PERFIL_VISIBLE });
        expect(enviadas).toMatchObject({ emisorPerfilId: 10, receptorPerfil: PERFIL_VISIBLE });
    });
});

describe("invitar a conversar", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"])(
        "RN-GEN-05 no se invita desde una postulación a un estudiante %s", async (estadoCuenta) => {
            vi.mocked(prisma.postulacion.findUnique).mockResolvedValue({
                id: 3, vacanteId: 4, editableHasta: null,
                vacante: { empresaId: empresaAprobada.id },
                estudiante: { id: 7, perfilComunidad: null, usuario: { estadoCuenta } },
            } as never);

            const res = await enviarInvitacionConversarAction({ contexto: "POSTULACION", postulacionId: 3, mensaje: MENSAJE });

            expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
            expect(prisma.perfilComunidad.create).not.toHaveBeenCalled();
            expect(prisma.solicitudContacto.create).not.toHaveBeenCalled();
        });

    it("RN-GEN-05 no se envía una propuesta directa a un estudiante oculto", async () => {
        vi.mocked(prisma.vacante.findFirst).mockResolvedValue({ id: 4 } as never);
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue({
            id: 20, estudianteId: 7, permitirPropuestas: true, estudiante: { usuario: { estadoCuenta: "DESACTIVADA" } },
        } as never);

        const res = await enviarInvitacionConversarAction({
            contexto: "PROPUESTA_DIRECTA", vacanteId: 4, estudiantePerfilId: 20, mensaje: MENSAJE,
        });

        expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.solicitudContacto.create).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 a un estudiante activo se le sigue invitando", async () => {
        vi.mocked(prisma.vacante.findFirst).mockResolvedValue({ id: 4 } as never);
        vi.mocked(prisma.perfilComunidad.findUnique).mockResolvedValue({
            id: 20, estudianteId: 7, permitirPropuestas: true, estudiante: { usuario: { estadoCuenta: "ACTIVA" } },
        } as never);
        vi.mocked(prisma.solicitudContacto.findFirst).mockResolvedValue(null);
        vi.mocked(prisma.conversacion.findFirst).mockResolvedValue(null);
        vi.mocked(prisma.solicitudContacto.create).mockResolvedValue({ id: 50 } as never);

        const res = await enviarInvitacionConversarAction({
            contexto: "PROPUESTA_DIRECTA", vacanteId: 4, estudiantePerfilId: 20, mensaje: MENSAJE,
        });

        expect(res).toMatchObject({ success: true, solicitudId: 50 });
    });
});

describe("responder una invitación", () => {
    beforeEach(() => {
        vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuarioEstudiante as never);
        vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
            { perfil: { id: 20 }, tipo: "ESTUDIANTE", entidadId: 7 } as never,
        );
        vi.mocked(prisma.solicitudContacto.findUnique).mockResolvedValue({
            id: 50, emisorPerfilId: 10, receptorPerfilId: 20, estatus: "PENDIENTE",
            expiraAt: new Date(Date.now() + 86_400_000),
            emisorPerfil: {
                estudiante: null,
                empresa: { estatus_verificacion: "SUSPENDIDA", usuario: { estadoCuenta: "ACTIVA" } },
            },
        } as never);
    });

    it("RN-GEN-05 no se acepta la invitación de una empresa que ya no se muestra", async () => {
        const res = await responderInvitacionAction({ solicitudId: 50, respuesta: "ACEPTAR" });

        expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 rechazarla sí se puede", async () => {
        const res = await responderInvitacionAction({ solicitudId: 50, respuesta: "RECHAZAR" });

        expect(res).toMatchObject({ success: true });
        expect(prisma.solicitudContacto.update).toHaveBeenCalledWith(
            expect.objectContaining({ data: expect.objectContaining({ estatus: "RECHAZADA" }) }),
        );
    });
});
