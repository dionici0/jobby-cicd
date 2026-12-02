import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(), $executeRaw: vi.fn(),
        postulacion: { findUnique: vi.fn(), updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
        asignacionPlaza: { findUnique: vi.fn(), create: vi.fn() },
        postulacionEvento: { create: vi.fn() }, notificacion: { create: vi.fn() }, outboxEvento: { create: vi.fn() },
        perfilComunidad: { create: vi.fn() }, conversacion: { findFirst: vi.fn() },
        solicitudContacto: { findFirst: vi.fn(), create: vi.fn() },
    };
    return {
        tx, auth: vi.fn(), cuenta: vi.fn(), bloqueo: vi.fn(),
        transaction: vi.fn(async (callback: (cliente: typeof tx) => Promise<unknown>) => callback(tx)),
    };
});
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.auth }));
vi.mock("./transaccion", () => ({
    ErrorProcesoSeleccion: class extends Error {},
    ejecutarTransaccionSeleccion: mocks.transaction, bloquearCuentaActor: mocks.cuenta,
    bloquearPostulacion: mocks.bloqueo,
}));
import { seleccionarCandidatoService } from "./seleccionarCandidato";
import { AVISO_SELECCION, CONFIRMACION_SELECCION, TITULO_SELECCION } from "./textosDecision";

const ahora = new Date("2026-10-04T12:00:00Z");
const mensaje = "Te llamaremos el jueves para agendar la entrevista.";
const vacante = { id: 10, empresaId: 20, procesoConcluidoAt: null, empresa: { estatus_verificacion: "APROBADA" } };
const post = {
    id: 30, version: 4, estatus: "ENVIADA", editableHasta: ahora, primeraVistaAt: null,
    vacanteId: 10, estudianteId: 40,
    estudiante: { id: 40, usuarioId: 50, nombre: "Ana", apellidoPaterno: "Perez", usuario: { correo: "ana@example.test" } },
    vacante: { id: 10, empresaId: 20, titulo: "Practicas", empresa: { id: 20, nombre_comercial: "Empresa" } },
};
const seleccionar = (cambios: Partial<Parameters<typeof seleccionarCandidatoService>[0]> = {}) =>
    seleccionarCandidatoService({ postulacionId: 30, mensajePublico: mensaje, ...cambios });

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.transaction.mockImplementation(async (callback) => callback(mocks.tx));
    mocks.auth.mockResolvedValue({ id: 1, empresa: { id: 999, estatus_verificacion: "APROBADA" } });
    mocks.cuenta.mockResolvedValue({ id: 1, empresa: { id: 20 } });
    mocks.bloqueo.mockResolvedValue(vacante);
    mocks.tx.postulacion.findUnique.mockResolvedValue(post);
    mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 1 });
    mocks.tx.postulacion.findUniqueOrThrow.mockResolvedValue({ ...post, version: 5, estatus: "ACEPTADA" });
});
afterEach(() => vi.useRealTimers());

describe("seleccionarCandidatoService (RN-POS-08, RN-POS-09, RN-POS-13)", () => {
    it("RN-POS-08 bloquea en orden y deja la postulación Seleccionada, con evento, aviso y correo, sin reserva", async () => {
        expect(await seleccionar({ versionEsperada: 4 })).toEqual({ success: true, message: CONFIRMACION_SELECCION });
        expect(mocks.cuenta).toHaveBeenCalledWith(mocks.tx, { usuarioId: 1, rol: "EMPRESA" });
        expect(mocks.cuenta.mock.invocationCallOrder[0]).toBeLessThan(mocks.bloqueo.mock.invocationCallOrder[0]);
        expect(mocks.bloqueo.mock.invocationCallOrder[0]).toBeLessThan(mocks.tx.postulacion.findUnique.mock.invocationCallOrder[0]);
        expect(mocks.tx.postulacion.updateMany).toHaveBeenCalledWith({
            where: expect.objectContaining({ id: 30, version: 4, estatus: "ENVIADA", editableHasta: { lte: ahora }, vacante: { empresaId: 20, procesoConcluidoAt: null } }),
            data: expect.objectContaining({ estatus: "ACEPTADA", resueltaAt: ahora }),
        });
        expect(mocks.tx.postulacionEvento.create).toHaveBeenCalledWith({ data: expect.objectContaining({ secuencia: 5, estatusNuevo: "ACEPTADA", mensajePublico: mensaje, autorMensaje: "EMPRESA" }) });
        // DEC-024: sin plazas ni reservas, y sin tocar la tabla de asignaciones
        expect(mocks.tx.asignacionPlaza.findUnique).not.toHaveBeenCalled();
        expect(mocks.tx.asignacionPlaza.create).not.toHaveBeenCalled();
        expect(mocks.tx.$queryRaw).not.toHaveBeenCalled();
    });

    it("RN-POS-08 el aviso y el correo dicen que la empresa quiere continuar, junto con su mensaje", async () => {
        await seleccionar();
        expect(mocks.tx.notificacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({
            usuarioId: 50, titulo: TITULO_SELECCION, enlace: "/mis-postulaciones",
            mensaje: expect.stringMatching(new RegExp(`^${AVISO_SELECCION.replace(".", "\\.")}.*${mensaje}`)),
        }) });
        const correo = mocks.tx.outboxEvento.create.mock.calls[0][0].data;
        expect(correo).toMatchObject({ destinatarioEmail: "ana@example.test", titulo: TITULO_SELECCION, claveDeduplicacion: "seleccion:30:5", estado: "PENDIENTE" });
        expect(correo.mensaje).toContain(AVISO_SELECCION);
        expect(correo.mensaje).toContain(mensaje);
        expect(`${correo.asunto} ${correo.mensaje}`).not.toMatch(/reserva|plaza|confirmar|declinar/i);
    });

    it("RN-POS-13 no crea perfiles de comunidad ni invitaciones de chat", async () => {
        await seleccionar();
        expect(mocks.tx.perfilComunidad.create).not.toHaveBeenCalled();
        expect(mocks.tx.conversacion.findFirst).not.toHaveBeenCalled();
        expect(mocks.tx.solicitudContacto.findFirst).not.toHaveBeenCalled();
        expect(mocks.tx.solicitudContacto.create).not.toHaveBeenCalled();
    });

    it("RN-POS-11 sin mensaje no selecciona ni abre la transacción", async () => {
        for (const mensajePublico of [undefined, "", "   "]) {
            expect(await seleccionar({ mensajePublico })).toEqual({ success: false, error: "El mensaje no puede estar vacío." });
        }
        expect(await seleccionar({ mensajePublico: "x".repeat(1001) })).toMatchObject({ success: false });
        expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it.each(["SUSPENDIDA", "PENDIENTE", "RECHAZADA"])("rechaza empresa fresca %s sin confiar en la captura", async (estado) => {
        mocks.bloqueo.mockResolvedValue({ ...vacante, empresa: { estatus_verificacion: estado } });
        expect(await seleccionar()).toMatchObject({ success: false });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("RN-POS-06 una empresa en correcciones que ya fue aprobada no selecciona: «Seleccionada» es definitiva (DEC-019)", async () => {
        mocks.bloqueo.mockResolvedValue({ ...vacante, empresa: { estatus_verificacion: "REQUIERE_CAMBIOS", primeraAprobacionAt: new Date() } });
        expect(await seleccionar()).toEqual({ success: false, error: expect.stringContaining("pero no seleccionar") });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("rechaza version obsoleta sin reintentar la version", async () => {
        expect(await seleccionar({ versionEsperada: 3 })).toMatchObject({ success: false });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("HZ-54 una candidatura que ya no está en proceso se rechaza con su etiqueta, no con el nombre interno", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue({ ...post, estatus: "RECHAZADA" });
        const resultado = await seleccionar();
        expect(resultado).toMatchObject({ success: false, error: expect.stringContaining("«No seleccionada»") });
        expect(resultado.error).not.toContain("RECHAZADA");
    });

    it("un CAS fallido aborta el callback y no emite eventos", async () => {
        mocks.tx.postulacion.updateMany.mockResolvedValue({ count: 0 });
        expect(await seleccionar()).toMatchObject({ success: false, error: expect.stringContaining("modificada") });
        await expect(mocks.transaction.mock.results[0].value).rejects.toThrow("modificada");
        expect(mocks.tx.postulacionEvento.create).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.create).not.toHaveBeenCalled();
        expect(mocks.transaction).toHaveBeenCalledOnce();
    });

    it.each(["PAUSADA", "VENCIDA", "CERRADA"])("no agrega gate de vacante %s sin conclusion formal", async (estatus) => {
        mocks.bloqueo.mockResolvedValue({ ...vacante, estatus });
        expect(await seleccionar()).toMatchObject({ success: true });
    });

    it("valida gracia, propiedad y conclusion despues del bloqueo", async () => {
        mocks.tx.postulacion.findUnique.mockResolvedValue({ ...post, editableHasta: new Date(ahora.getTime() + 1) });
        expect(await seleccionar()).toMatchObject({ success: false });
        mocks.tx.postulacion.findUnique.mockResolvedValue(post);
        mocks.bloqueo.mockResolvedValue({ ...vacante, empresaId: 21 });
        expect(await seleccionar()).toMatchObject({ success: false });
        mocks.bloqueo.mockResolvedValue({ ...vacante, procesoConcluidoAt: ahora });
        expect(await seleccionar()).toMatchObject({ success: false });
        expect(mocks.tx.postulacion.updateMany).not.toHaveBeenCalled();
    });

    it("usa el reloj posterior a los bloqueos para la gracia y la resolución", async () => {
        const despues = new Date(ahora.getTime() + 60000);
        mocks.bloqueo.mockImplementation(async () => { vi.setSystemTime(despues); return vacante; });
        expect(await seleccionar()).toMatchObject({ success: true });
        expect(mocks.tx.postulacion.updateMany.mock.calls[0][0].data.resueltaAt).toEqual(despues);
    });

    it("no expone errores internos", async () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.bloqueo.mockRejectedValue(new Error("secret database detail"));
        expect(await seleccionar()).toEqual({ success: false, error: "Error interno al procesar la selección del candidato." });
        expect(log).toHaveBeenCalled();
        log.mockRestore();
    });
});
