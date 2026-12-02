import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: vi.fn() }));
vi.mock("@/actions/comunidad/helpers", () => ({
    obtenerOCrearPerfilComunidad: vi.fn(),
    existeBloqueoBilateral: vi.fn(),
}));
vi.mock("@/actions/chat/solicitudes", () => ({ obtenerSolicitudesContactoAction: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        mensaje: { findUnique: vi.fn(), findMany: vi.fn() },
        conversacion: { findUnique: vi.fn() },
        participanteConversacion: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() },
        $transaction: vi.fn(),
    },
}));
vi.mock("next/cache", () => ({
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    unstable_cache: (fn: unknown) => fn,
}));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/chatPubSub", () => ({ emitirNuevoMensaje: vi.fn(), emitirEventoPerfil: vi.fn() }));

import {
    consultarMensajesDeltaAction, enviarMensajeAction, obtenerConversacionesBandejaAction,
} from "./mensajes";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { existeBloqueoBilateral, obtenerOCrearPerfilComunidad } from "@/actions/comunidad/helpers";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

const MI_PERFIL = 10;
const OTRO_PERFIL = 20;
const LECTURA = new Date("2026-11-04T15:00:00Z");

const usuario = { id: 1, rol: "EMPRESA", estudiante: null, empresa: { id: 5, nombre_comercial: "Mi empresa" } };

function estudiante(estadoCuenta: string) {
    return {
        id: 7, nombre: "Ana", apellidoPaterno: "Pérez", foto_perfil_url: "https://img/ana.png",
        carrera: { nombre: "TI" }, usuario: { estadoCuenta },
    };
}

function empresa(estatus_verificacion: string, estadoCuenta = "ACTIVA") {
    return {
        id: 8, nombre_comercial: "Acme", logo_url: "https://img/acme.png", municipio: "Othón P. Blanco",
        estatus_verificacion, usuario: { estadoCuenta },
    };
}

function participacion(perfilOtro: { estudiante: unknown; empresa: unknown }) {
    return {
        id: 1, perfilId: MI_PERFIL, ultimaLecturaSecuencia: 2, silenciado: false,
        conversacion: {
            id: 99, contexto: "POSTULACION", estatus: "ACTIVA", ultimaSecuencia: 3, ultimoMensajeAt: LECTURA,
            vacante: { id: 3, titulo: "Desarrollador", tipo_contrato: "ESTADIA" }, postulacion: null,
            mensajes: [{ cuerpo: "Hola", secuencia: 3, createdAt: LECTURA, emisorPerfilId: OTRO_PERFIL }],
            participantes: [
                {
                    perfilId: MI_PERFIL, ultimaLecturaSecuencia: 2, ultimaLecturaAt: LECTURA,
                    perfil: { id: MI_PERFIL, estudiante: null, empresa: empresa("APROBADA") },
                },
                {
                    perfilId: OTRO_PERFIL, ultimaLecturaSecuencia: 3, ultimaLecturaAt: LECTURA,
                    perfil: { id: OTRO_PERFIL, ...perfilOtro },
                },
            ],
        },
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getUsuarioAutenticado).mockResolvedValue(usuario as never);
    vi.mocked(obtenerOCrearPerfilComunidad).mockResolvedValue(
        { perfil: { id: MI_PERFIL }, tipo: "EMPRESA", entidadId: 5 } as never,
    );
    vi.mocked(existeBloqueoBilateral).mockResolvedValue(false);
});

describe("bandeja de mensajes", () => {
    it("RN-GEN-05 muestra como Usuario no disponible a un estudiante que ya no está activo", async () => {
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue(
            [participacion({ estudiante: estudiante("DESACTIVADA"), empresa: null })] as never,
        );

        const [conversacion] = await obtenerConversacionesBandejaAction();

        expect(conversacion.contraparte).toEqual({
            perfilId: OTRO_PERFIL, disponible: false, estudiante: null, empresa: null, ultimaLecturaAt: null,
        });
        // Sin presencia de la cuenta oculta; la propia se conserva.
        expect(conversacion.participantes).toEqual([
            { perfilId: MI_PERFIL, ultimaLecturaSecuencia: 2, ultimaLecturaAt: LECTURA.toISOString() },
            { perfilId: OTRO_PERFIL, ultimaLecturaSecuencia: 3, ultimaLecturaAt: null },
        ]);
        // El historial (último mensaje y vacante) sigue.
        expect(conversacion.ultimoMensaje).toMatchObject({ cuerpo: "Hola", esMio: false });
        expect(conversacion.vacante).toMatchObject({ titulo: "Desarrollador" });
    });

    it.each(["SUSPENDIDA", "PENDIENTE", "REQUIERE_CAMBIOS"])(
        "RN-GEN-05 muestra como Usuario no disponible a una empresa %s", async (estatus) => {
            vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue(
                [participacion({ estudiante: null, empresa: empresa(estatus) })] as never,
            );

            const [conversacion] = await obtenerConversacionesBandejaAction();

            expect(conversacion.contraparte).toMatchObject({ disponible: false, empresa: null, estudiante: null });
        });

    it("RN-CTA-19 si la cuenta del estudiante se borró, la conversación queda como \"Estudiante dado de baja\"", async () => {
        const sinContraparte = participacion({ estudiante: null, empresa: null });
        sinContraparte.conversacion.participantes = [sinContraparte.conversacion.participantes[0]];
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue([sinContraparte] as never);

        const [conversacion] = await obtenerConversacionesBandejaAction();

        expect(conversacion.contraparte).toEqual({
            perfilId: null, disponible: false, dadoDeBaja: true, estudiante: null, empresa: null, ultimaLecturaAt: null,
        });
        expect(conversacion.ultimoMensaje).toMatchObject({ cuerpo: "Hola" });
    });

    it("RN-GEN-05 una contraparte activa se muestra con su nombre y su foto", async () => {
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue(
            [participacion({ estudiante: estudiante("ACTIVA"), empresa: null })] as never,
        );

        const [conversacion] = await obtenerConversacionesBandejaAction();

        expect(conversacion.contraparte).toMatchObject({
            disponible: true,
            estudiante: { nombre: "Ana", foto_perfil_url: "https://img/ana.png" },
            ultimaLecturaAt: LECTURA.toISOString(),
        });
    });
});

describe("mensajes de una conversación (delta)", () => {
    function mensaje(id: number, emisorPerfilId: number, perfil: { estudiante: unknown; empresa: unknown }) {
        return {
            id, conversacionId: 99, emisorPerfilId, emisorUsuarioId: id, secuencia: id, cuerpo: `Mensaje ${id}`,
            createdAt: LECTURA, documentoPermiso: null, emisorPerfil: { id: emisorPerfilId, ...perfil },
        };
    }

    beforeEach(() => {
        vi.mocked(prisma.participanteConversacion.findUnique).mockResolvedValue({ id: 1 } as never);
        vi.mocked(prisma.participanteConversacion.update).mockResolvedValue({} as never);
    });

    it("RN-GEN-05 conserva el mensaje de una cuenta oculta sin su nombre ni su foto", async () => {
        // Quien mira es una empresa suspendida: su propia cuenta nunca se oculta.
        const miPerfil = { estudiante: null, empresa: empresa("SUSPENDIDA") };
        vi.mocked(prisma.mensaje.findMany).mockResolvedValue([
            mensaje(1, OTRO_PERFIL, { estudiante: estudiante("BAJA_SOLICITADA"), empresa: null }),
            mensaje(2, MI_PERFIL, miPerfil),
        ] as never);
        vi.mocked(prisma.participanteConversacion.findMany)
            .mockResolvedValueOnce([
                { perfilId: MI_PERFIL, ultimaLecturaSecuencia: 2, ultimaLecturaAt: LECTURA, perfil: miPerfil },
                {
                    perfilId: OTRO_PERFIL, ultimaLecturaSecuencia: 1, ultimaLecturaAt: LECTURA,
                    perfil: { estudiante: estudiante("BAJA_SOLICITADA"), empresa: null },
                },
            ] as never)
            .mockResolvedValueOnce([] as never);

        const res = await consultarMensajesDeltaAction({ conversacionId: 99, desdeSecuencia: 0 });

        expect(res.success).toBe(true);
        const [deOtro, mio] = res.mensajes;
        expect(deOtro.cuerpo).toBe("Mensaje 1");
        expect(deOtro.emisorPerfil).toEqual({ id: OTRO_PERFIL, estudiante: null, empresa: null, disponible: false, dadoDeBaja: false });
        expect(mio.emisorPerfil).toMatchObject({ empresa: { nombre_comercial: "Acme" } });
        expect(res.participantes).toEqual([
            { perfilId: MI_PERFIL, ultimaLecturaSecuencia: 2, ultimaLecturaAt: LECTURA },
            { perfilId: OTRO_PERFIL, ultimaLecturaSecuencia: 1, ultimaLecturaAt: null },
        ]);
    });

    it("RN-CTA-19 el mensaje de un estudiante cuya cuenta se borró se conserva sin autor", async () => {
        vi.mocked(prisma.mensaje.findMany).mockResolvedValue([
            { ...mensaje(1, OTRO_PERFIL, { estudiante: null, empresa: null }), emisorPerfilId: null, emisorUsuarioId: null, emisorPerfil: null },
        ] as never);
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValueOnce([
            { perfilId: MI_PERFIL, ultimaLecturaSecuencia: 1, ultimaLecturaAt: LECTURA, perfil: { estudiante: null, empresa: empresa("APROBADA") } },
        ] as never).mockResolvedValueOnce([] as never);

        const res = await consultarMensajesDeltaAction({ conversacionId: 99, desdeSecuencia: 0 });

        expect(res.mensajes[0]).toMatchObject({ cuerpo: "Mensaje 1", emisorPerfil: { id: null, disponible: false, dadoDeBaja: true, estudiante: null, empresa: null } });
    });

    it("HZ-99 RN-GEN-05 los mensajes no traen el archivo, y el de una cuenta oculta tampoco su documento", async () => {
        const documentoPermiso = { id: 4, estatus: "ACTIVO", documento: { id: 2, titulo: "CV de Ana" } };
        vi.mocked(prisma.mensaje.findMany).mockResolvedValue([
            { ...mensaje(1, OTRO_PERFIL, { estudiante: estudiante("DESACTIVADA"), empresa: null }), documentoPermiso },
            { ...mensaje(2, OTRO_PERFIL, { estudiante: estudiante("ACTIVA"), empresa: null }), documentoPermiso },
        ] as never);
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue([] as never);

        const res = await consultarMensajesDeltaAction({ conversacionId: 99, desdeSecuencia: 0 });

        const consulta = vi.mocked(prisma.mensaje.findMany).mock.calls[0][0] as {
            include: { documentoPermiso: { include: { documento: { select: Record<string, boolean> } } } };
        };
        expect(consulta.include.documentoPermiso.include.documento.select).not.toHaveProperty("archivoUrl");
        const [oculto, visible] = res.mensajes;
        expect(oculto.documentoPermiso).toBeNull();
        expect(visible.documentoPermiso).toEqual(documentoPermiso);
    });
});

describe("enviar mensaje", () => {
    function conversacion(perfilOtro: { estudiante: unknown; empresa: unknown }) {
        return {
            id: 99, estatus: "ACTIVA",
            participantes: [
                { perfilId: MI_PERFIL, perfil: { estudiante: null, empresa: empresa("APROBADA") } },
                { perfilId: OTRO_PERFIL, perfil: perfilOtro },
            ],
        };
    }

    beforeEach(() => {
        vi.mocked(prisma.mensaje.findUnique).mockResolvedValue(null);
    });

    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"])(
        "RN-GEN-05 no se puede escribir a un estudiante %s", async (estadoCuenta) => {
            vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(
                conversacion({ estudiante: estudiante(estadoCuenta), empresa: null }) as never,
            );

            const res = await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k1" });

            expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

    it("RN-CTA-19 no se puede escribir en una conversación cuyo estudiante borró su cuenta", async () => {
        const sola = conversacion({ estudiante: null, empresa: null });
        sola.participantes = [sola.participantes[0]];
        vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(sola as never);

        const res = await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k1" });

        expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 no se puede escribir a una empresa que ya no está aprobada", async () => {
        vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(
            conversacion({ estudiante: null, empresa: empresa("SUSPENDIDA") }) as never,
        );

        const res = await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k1" });

        expect(res).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it("RN-GEN-05 a una cuenta activa se le sigue escribiendo", async () => {
        vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(
            conversacion({ estudiante: estudiante("ACTIVA"), empresa: null }) as never,
        );
        vi.mocked(prisma.$transaction).mockResolvedValue({ id: 5, secuencia: 4, cuerpo: "Hola" } as never);
        vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue([] as never);

        const res = await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k1" });

        expect(res).toMatchObject({ success: true, duplicado: false });
        expect(prisma.$transaction).toHaveBeenCalledOnce();
    });

    describe("correo de mensaje nuevo", () => {
        const destinatarioFueraDeLinea = [{
            perfilId: OTRO_PERFIL, ultimaLecturaAt: null,
            perfil: { estudiante: { usuario: { correo: "ana@utchetumal.edu.mx" } }, empresa: null },
        }];

        beforeEach(() => {
            vi.mocked(prisma.$transaction).mockResolvedValue({ id: 5, secuencia: 4, cuerpo: "Hola" } as never);
            vi.mocked(prisma.participanteConversacion.findMany).mockResolvedValue(destinatarioFueraDeLinea as never);
        });

        it("RN-GEN-05 si quien escribe ya no se muestra, no se manda el correo con su nombre", async () => {
            const conv = conversacion({ estudiante: estudiante("ACTIVA"), empresa: null });
            conv.participantes[0].perfil = { estudiante: null, empresa: empresa("SUSPENDIDA") };
            vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(conv as never);

            const res = await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k2" });

            expect(res).toMatchObject({ success: true });
            expect(sendEmail).not.toHaveBeenCalled();
        });

        it("si quien escribe se muestra, el correo sale con su nombre", async () => {
            vi.mocked(prisma.conversacion.findUnique).mockResolvedValue(
                conversacion({ estudiante: estudiante("ACTIVA"), empresa: null }) as never,
            );

            await enviarMensajeAction({ conversacionId: 99, cuerpo: "Hola", claveIdempotencia: "k3" });

            expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
                to: "ana@utchetumal.edu.mx", subject: expect.stringContaining("Mi empresa"),
            }));
        });
    });
});
