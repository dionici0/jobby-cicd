// @vitest-environment node
// RN-GEN-01 (P-GEN-05, DEC-058; PM 2026-11-24): con el chat o la comunidad apagados, cada acción se niega antes de
// leer la sesión o tocar la base.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
    const accesos: string[] = [];
    // Cualquier uso de la base queda registrado: la prueba exige que no haya ninguno
    const prisma = new Proxy({}, {
        get(_destino, propiedad) {
            accesos.push(String(propiedad));
            return new Proxy(() => Promise.resolve(null), { get: () => () => Promise.resolve(null) });
        },
    });
    return { accesos, prisma, getUsuarioAutenticado: vi.fn(), getSession: vi.fn() };
});

vi.mock("@/lib/prisma", () => ({ prisma: m.prisma }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: m.getUsuarioAutenticado }));
vi.mock("@/lib/session", () => ({ getSession: m.getSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));

import { MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import * as chatEstudiante from "./chat/chatEstudiante";
import * as documentos from "./chat/documentos";
import * as mensajes from "./chat/mensajes";
import * as solicitudes from "./chat/solicitudes";
import * as comentarios from "./comunidad/comentarios";
import * as conexiones from "./comunidad/conexiones";
import * as gruposCarrera from "./comunidad/gruposCarrera";
import * as perfil from "./comunidad/perfil";
import * as publicaciones from "./comunidad/publicaciones";
import * as publicacionesEstudiante from "./comunidad/publicacionesEstudiante";
import * as seguimientos from "./comunidad/seguimientos";
import * as solicitudesSeguimiento from "./comunidad/solicitudesSeguimiento";
import * as moderacion from "./comunidad/moderacion";
import * as publicacionTarjeta from "./experiencias/publicacion";

type Accion = (...args: never[]) => Promise<unknown>;
const ACCIONES_CHAT: Record<string, Accion> = {
    obtenerMisDocumentosAction: documentos.obtenerMisDocumentosAction,
    subirDocumentoEstudianteAction: documentos.subirDocumentoEstudianteAction,
    eliminarDocumentoEstudianteAction: documentos.eliminarDocumentoEstudianteAction,
    compartirDocumentoEnChatAction: documentos.compartirDocumentoEnChatAction,
    revocarPermisoDocumentoAction: documentos.revocarPermisoDocumentoAction,
    validarDescargaDocumentoAction: documentos.validarDescargaDocumentoAction,
    enviarMensajeAction: mensajes.enviarMensajeAction,
    consultarMensajesDeltaAction: mensajes.consultarMensajesDeltaAction,
    marcarLecturaConversacionAction: mensajes.marcarLecturaConversacionAction,
    obtenerConversacionesBandejaAction: mensajes.obtenerConversacionesBandejaAction,
    invalidarCacheBandeja: mensajes.invalidarCacheBandeja,
    obtenerEstadoMensajeriaFlotanteAction: mensajes.obtenerEstadoMensajeriaFlotanteAction,
    enviarInvitacionConversarAction: solicitudes.enviarInvitacionConversarAction,
    responderInvitacionAction: solicitudes.responderInvitacionAction,
    cancelarInvitacionAction: solicitudes.cancelarInvitacionAction,
    obtenerSolicitudesContactoAction: solicitudes.obtenerSolicitudesContactoAction,
    iniciarChatConexionAction: chatEstudiante.iniciarChatConexionAction,
};
const ACCIONES_COMUNIDAD: Record<string, Accion> = {
    crearComentarioAction: comentarios.crearComentarioAction,
    eliminarComentarioAction: comentarios.eliminarComentarioAction,
    obtenerComentariosPublicacionAction: comentarios.obtenerComentariosPublicacionAction,
    obtenerMasRespuestasHiloAction: comentarios.obtenerMasRespuestasHiloAction,
    solicitarConexionAction: conexiones.solicitarConexionAction,
    responderSolicitudConexionAction: conexiones.responderSolicitudConexionAction,
    cancelarSolicitudConexionAction: conexiones.cancelarSolicitudConexionAction,
    eliminarConexionAction: conexiones.eliminarConexionAction,
    obtenerConexionesAction: conexiones.obtenerConexionesAction,
    obtenerSugerenciasConexionesAction: conexiones.obtenerSugerenciasConexionesAction,
    obtenerMiGrupoCarreraAction: gruposCarrera.obtenerMiGrupoCarreraAction,
    publicarEnGrupoCarreraAction: gruposCarrera.publicarEnGrupoCarreraAction,
    obtenerMiPerfilComunidadAction: perfil.obtenerMiPerfilComunidadAction,
    actualizarConfiguracionComunidadAction: perfil.actualizarConfiguracionComunidadAction,
    crearPublicacionEmpresaAction: publicaciones.crearPublicacionEmpresaAction,
    establecerReaccionAction: publicaciones.establecerReaccionAction,
    obtenerMuroComunidadAction: publicaciones.obtenerMuroComunidadAction,
    compartirPublicacionAction: publicaciones.compartirPublicacionAction,
    crearPublicacionEstudianteAction: publicacionesEstudiante.crearPublicacionEstudianteAction,
    establecerSeguimientoAction: seguimientos.establecerSeguimientoAction,
    establecerBloqueoAction: seguimientos.establecerBloqueoAction,
    obtenerEstadoRelacionAction: seguimientos.obtenerEstadoRelacionAction,
    enviarSolicitudSeguimientoAction: solicitudesSeguimiento.enviarSolicitudSeguimientoAction,
    responderSolicitudSeguimientoAction: solicitudesSeguimiento.responderSolicitudSeguimientoAction,
    cancelarSolicitudSeguimientoAction: solicitudesSeguimiento.cancelarSolicitudSeguimientoAction,
    obtenerSolicitudesSeguimientoRecibidasAction: solicitudesSeguimiento.obtenerSolicitudesSeguimientoRecibidasAction,
    obtenerEstadoRelacionCompletoAction: solicitudesSeguimiento.obtenerEstadoRelacionCompletoAction,
    publicarTarjetaLogroAction: publicacionTarjeta.publicarTarjetaLogroAction,
};

/** Una respuesta de «apagado»: lleva el mensaje, o viene vacía/negativa sin datos. */
function esRespuestaApagada(resultado: unknown): boolean {
    if (resultado === null) return true;
    if (Array.isArray(resultado)) return resultado.length === 0;
    if (typeof resultado !== "object") return false;
    const r = resultado as Record<string, unknown>;
    if (r.error === MENSAJE_FUNCION_APAGADA) return true;
    // Las consultas devuelven su forma vacía: listas vacías y banderas en falso
    return Object.values(r).every((v) => v === false || v === null || (Array.isArray(v) && v.length === 0));
}

beforeEach(() => {
    m.accesos.length = 0;
    m.getUsuarioAutenticado.mockReset();
    m.getSession.mockReset();
});

afterEach(() => {
    vi.unstubAllEnvs();
});

function esperarSinSesionNiBase() {
    expect(m.getUsuarioAutenticado).not.toHaveBeenCalled();
    expect(m.getSession).not.toHaveBeenCalled();
    expect(m.accesos).toEqual([]);
}

describe("acciones con su interruptor apagado (RN-GEN-01)", () => {
    it.each(Object.entries(ACCIONES_CHAT))("con el chat apagado %s se niega sin sesión ni base", async (_nombre, accion) => {
        vi.stubEnv("INTERRUPTOR_CHAT", "");
        expect(esRespuestaApagada(await accion({} as never))).toBe(true);
        esperarSinSesionNiBase();
    });

    it.each(Object.entries(ACCIONES_COMUNIDAD))("con la comunidad apagada %s se niega sin sesión ni base", async (_nombre, accion) => {
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        expect(esRespuestaApagada(await accion({} as never))).toBe(true);
        esperarSinSesionNiBase();
    });

    it("retirar del muro una estadía ya compartida sigue disponible con la comunidad apagada", async () => {
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        m.getUsuarioAutenticado.mockResolvedValue(null);
        expect(await publicacionTarjeta.retirarTarjetaLogroAction({ experienciaId: 1 })).not.toEqual({ success: false, error: MENSAJE_FUNCION_APAGADA });
        expect(m.getUsuarioAutenticado).toHaveBeenCalled();
    });

    it("abrir un chat desde una conexión pide los dos: con la comunidad apagada también se niega", async () => {
        vi.stubEnv("INTERRUPTOR_CHAT", "true");
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        expect(await chatEstudiante.iniciarChatConexionAction({ conexionPerfilId: 1 }))
            .toEqual({ success: false, error: MENSAJE_FUNCION_APAGADA });
        esperarSinSesionNiBase();
    });

    it("con la comunidad apagada no se reporta contenido; un testimonio depende de su propio interruptor", async () => {
        const reporte = { targetId: 1, tipo: "SPAM" } as const;
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        for (const tipoDestino of ["PUBLICACION", "COMENTARIO", "PERFIL_EMPRESA", "PERFIL_ESTUDIANTE"] as const) {
            expect(await moderacion.crearReporteAction({ ...reporte, tipoDestino } as never)).toEqual({ error: MENSAJE_FUNCION_APAGADA });
        }
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "");
        expect(await moderacion.crearReporteAction({ ...reporte, tipoDestino: "TESTIMONIO_EMPRESA" } as never))
            .toEqual({ error: MENSAJE_FUNCION_APAGADA });
        esperarSinSesionNiBase();
    });
});
