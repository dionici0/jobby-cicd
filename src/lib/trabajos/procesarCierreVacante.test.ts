import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusPostulacion, type Empresa, type Prisma, type TrabajoCierre, type Vacante } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { procesarLoteCierreVacante } from "./procesarCierreVacante";

type Candidato = Prisma.PostulacionGetPayload<{
    include: { estudiante: { select: {
        id: true; nombre: true; apellidoPaterno: true; usuarioId: true;
        usuario: { select: { id: true; correo: true } };
    } } };
}>;
type Convocatoria = Pick<Vacante, "id" | "procesoConcluidoAt" | "causaConclusion" | "titulo"> & {
    empresa: Pick<Empresa, "usuarioId" | "nombre_comercial"> & Partial<Pick<Empresa, "estatus_verificacion">>;
};

const mocks = vi.hoisted(() => ({
    ruta: vi.fn<(args: Prisma.TrabajoCierreFindManyArgs) => Promise<Pick<TrabajoCierre, "id" | "vacanteId">[]>>(),
    trabajo: vi.fn<(args: Prisma.TrabajoCierreFindUniqueArgs) => Promise<TrabajoCierre | null>>(),
    progreso: vi.fn<(args: Prisma.TrabajoCierreUpdateManyArgs) => Promise<Prisma.BatchPayload>>(),
    candidatos: vi.fn<(args: Prisma.PostulacionFindManyArgs) => Promise<Candidato[]>>(),
    cambio: vi.fn<(args: Prisma.PostulacionUpdateManyArgs) => Promise<Prisma.BatchPayload>>(),
    actualizada: vi.fn<(args: Prisma.PostulacionFindUniqueOrThrowArgs) => Promise<{ version: number }>>(),
    restantes: vi.fn<(args: Prisma.PostulacionCountArgs) => Promise<number>>(),
    evento: vi.fn<(args: Prisma.PostulacionEventoCreateArgs) => Promise<void>>(),
    notificacion: vi.fn<(args: Prisma.NotificacionCreateArgs) => Promise<void>>(),
    outbox: vi.fn<(args: Prisma.OutboxEventoCreateArgs) => Promise<void>>(),
    contactos: vi.fn<(args: Prisma.SolicitudContactoUpdateManyArgs) => Promise<Prisma.BatchPayload>>(),
    raw: vi.fn<(sql: TemplateStringsArray, ...values: unknown[]) => Promise<unknown[]>>(),
    revision: vi.fn<(sql: TemplateStringsArray, ...values: unknown[]) => Promise<number>>(),
    vacante: vi.fn<(args: Prisma.VacanteFindUniqueArgs) => Promise<Convocatoria | { empresaId: number } | null>>(),
    asignacion: vi.fn(),
    editarVacante: vi.fn(),
    transaccion: vi.fn(async (operacion: (tx: Prisma.TransactionClient) => Promise<unknown>) => operacion(prisma)),
}));

vi.mock("@/lib/prisma", () => ({ prisma: {
    $transaction: mocks.transaccion,
    $queryRaw: mocks.raw,
    $executeRaw: mocks.revision,
    trabajoCierre: { findMany: mocks.ruta, findUnique: mocks.trabajo, updateMany: mocks.progreso },
    vacante: { findUnique: mocks.vacante, update: mocks.editarVacante, updateMany: mocks.editarVacante },
    asignacionPlaza: { findMany: mocks.asignacion, count: mocks.asignacion, update: mocks.asignacion,
        updateMany: mocks.asignacion, create: mocks.asignacion, deleteMany: mocks.asignacion },
    postulacion: { findMany: mocks.candidatos, updateMany: mocks.cambio, findUniqueOrThrow: mocks.actualizada, count: mocks.restantes },
    postulacionEvento: { create: mocks.evento },
    notificacion: { create: mocks.notificacion },
    outboxEvento: { create: mocks.outbox },
    solicitudContacto: { updateMany: mocks.contactos },
} }));

const fecha = new Date("2026-10-04T12:00:00Z");
const trabajo: TrabajoCierre = {
    id: 7, vacanteId: 3, version: 4, estado: "PENDIENTE", cursorPostulacionId: 0,
    procesadas: 0, totalAfectadas: 0, ultimoError: null, createdAt: fecha, updatedAt: fecha,
};
function candidato(estatus: EstatusPostulacion = EstatusPostulacion.VISTA): Candidato {
    return {
        id: 11, vacanteId: 3, estudianteId: 9, estatus, version: 6,
        editableHasta: new Date(fecha.getTime() - 1), primeraVistaAt: fecha,
        resueltaAt: null, canceladaAt: null, motivoResolucion: null,
        cvArchivoId: null, perfil_snapshot: null, vacante_snapshot: null,
        createdAt: fecha, updatedAt: fecha,
        estudiante: { id: 9, nombre: "Ana", apellidoPaterno: "Perez", usuarioId: 20,
            usuario: { id: 20, correo: "ana@example.test" } },
    };
}

function configurarConclusion(causaConclusion: string) {
    mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: 2 } :
        { id: args.where.id!, titulo: "Vacante", procesoConcluidoAt: fecha, causaConclusion,
            empresa: { usuarioId: 30, nombre_comercial: "Empresa" } });
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(fecha);
    mocks.ruta.mockResolvedValue([{ id: 7, vacanteId: 3 }]);
    mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: 2 } :
        { id: args.where.id!, titulo: "Vacante", procesoConcluidoAt: fecha, causaConclusion: "CUPO_CUBIERTO",
            empresa: { usuarioId: 30, nombre_comercial: "Empresa" } });
    mocks.trabajo.mockResolvedValue(trabajo);
    mocks.candidatos.mockResolvedValue([]);
    mocks.restantes.mockResolvedValue(0);
    mocks.cambio.mockResolvedValue({ count: 1 });
    mocks.progreso.mockResolvedValue({ count: 1 });
    mocks.actualizada.mockResolvedValue({ version: 7 });
    mocks.raw.mockResolvedValue([{ id: 2 }]);
});

afterEach(() => vi.useRealTimers());

describe("procesarLoteCierreVacante", () => {
    it.each([
        { causa: "CUPO_CUBIERTO", prefijo: "rechazo-cupo", titulo: "Convocatoria finalizada",
            tituloNotificacion: "Convocatoria concluida", asunto: "Actualización: Vacante - Plazas cubiertas",
            publico: "Convocatoria concluida: Las plazas disponibles fueron cubiertas por otros postulantes seleccionados.",
            notificacion: 'La vacante "Vacante" en Empresa ha cubierto el 100% de sus plazas disponibles.',
            correo: "Te informamos que las plazas para esta posición han sido asignadas en su totalidad." },
        { causa: "CANCELADA_EMPRESA", prefijo: "rechazo-cierre-empresa", titulo: "Proceso de selección concluido por la empresa",
            tituloNotificacion: "Proceso de selección concluido por la empresa", asunto: "Actualización: Vacante - Selección concluida por la empresa",
            publico: "Convocatoria concluida: La empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.",
            notificacion: 'La empresa Empresa dio por concluido el proceso de selección de la vacante "Vacante". Tu candidatura no fue seleccionada.',
            correo: "La empresa Empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada." },
    ])("documenta motivo, mensajes y deduplicacion distintos para $causa", async (esperado) => {
        configurarConclusion(esperado.causa);
        mocks.candidatos.mockResolvedValue([candidato()]);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.cambio.mock.calls[0][0]).toMatchObject({
            where: { id: 11, estatus: "VISTA", version: 6, editableHasta: { lte: fecha } },
            data: { estatus: "RECHAZADA", motivoResolucion: esperado.causa, resueltaAt: fecha, version: { increment: 1 } },
        });
        expect(mocks.evento.mock.calls[0][0].data).toMatchObject({
            postulacionId: 11, actorRol: "EMPRESA", actorId: 30, secuencia: 7,
            estatusAnterior: "VISTA", estatusNuevo: "RECHAZADA", mensajePublico: esperado.publico, createdAt: fecha,
        });
        expect(mocks.notificacion.mock.calls[0][0].data).toMatchObject({
            usuarioId: 20, titulo: esperado.tituloNotificacion, mensaje: esperado.notificacion,
        });
        expect(mocks.outbox.mock.calls[0][0].data).toMatchObject({
            claveDeduplicacion: `${esperado.prefijo}:11:7`, asunto: esperado.asunto,
            titulo: esperado.titulo, mensaje: expect.stringContaining(esperado.correo), notBefore: fecha,
        });
        if (esperado.causa === "CANCELADA_EMPRESA") {
            const mensajes = [esperado.publico, esperado.notificacion, mocks.outbox.mock.calls[0][0].data.mensaje].join(" ");
            expect(mensajes).not.toMatch(/100%|plazas|cupo|cubiert|asignadas/i);
        }
        expect(mocks.evento.mock.invocationCallOrder[0]).toBeLessThan(mocks.notificacion.mock.invocationCallOrder[0]);
        expect(mocks.notificacion.mock.invocationCallOrder[0]).toBeLessThan(mocks.outbox.mock.invocationCallOrder[0]);
        expect(mocks.asignacion).not.toHaveBeenCalled();
        expect(mocks.editarVacante).not.toHaveBeenCalled();
    });

    it("RN-CTA-11 con la empresa desactivada, rechaza con un mensaje neutro que no dice por qué y el cierre lo firma la escuela", async () => {
        configurarConclusion("EMPRESA_DESACTIVADA");
        mocks.candidatos.mockResolvedValue([candidato()]);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.cambio.mock.calls[0][0].data).toMatchObject({ estatus: "RECHAZADA", motivoResolucion: "EMPRESA_DESACTIVADA" });
        const neutro = "Esta vacante se cerró y tu postulación ya no continuará. Gracias por tu interés; sigue explorando otras vacantes en Joby.";
        expect(mocks.evento.mock.calls[0][0].data).toMatchObject({ actorRol: "ADMIN", actorId: null, mensajePublico: neutro });
        expect(mocks.notificacion.mock.calls[0][0].data).toMatchObject({ usuarioId: 20, titulo: "La vacante se cerró" });
        expect(mocks.outbox.mock.calls[0][0].data).toMatchObject({ claveDeduplicacion: "rechazo-empresa-desactivada:11:7", asunto: "Actualización: Vacante" });
        const mensajes = [mocks.evento.mock.calls[0][0].data.mensajePublico, mocks.notificacion.mock.calls[0][0].data.mensaje,
            mocks.outbox.mock.calls[0][0].data.mensaje].join(" ");
        expect(mensajes).not.toMatch(/desactiv|suspend|Empresa |motivo/i);
    });

    it("no duplica efectos al repetir un cierre de empresa completado ni al recibir otro job sin pendientes", async () => {
        configurarConclusion("CANCELADA_EMPRESA");
        mocks.candidatos.mockResolvedValueOnce([candidato()]).mockResolvedValueOnce([candidato()]).mockResolvedValue([]);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        mocks.trabajo.mockResolvedValue({ ...trabajo, version: 5, estado: "COMPLETADO", cursorPostulacionId: 11, procesadas: 1 });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false });
        expect(mocks.progreso).toHaveBeenCalledTimes(1);
        mocks.ruta.mockResolvedValue([{ id: 8, vacanteId: 3 }]);
        mocks.trabajo.mockResolvedValue({ ...trabajo, id: 8 });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: true, cursor: 0 });
        expect(mocks.progreso.mock.calls[1][0].data).toMatchObject({ estado: "COMPLETADO", procesadas: { increment: 0 } });
        expect(mocks.cambio).toHaveBeenCalledTimes(1);
        expect(mocks.evento).toHaveBeenCalledTimes(1);
        expect(mocks.notificacion).toHaveBeenCalledTimes(1);
        expect(mocks.outbox).toHaveBeenCalledTimes(1);
        expect(mocks.contactos).toHaveBeenCalledTimes(1);
        expect(mocks.revision).toHaveBeenCalledTimes(1);
    });

    it.each(["APROBADA", "SUSPENDIDA"] as const)("cierre formal de empresa %s solo resuelve no seleccionadas y no toca reservas ni confirmadas", async (estatus_verificacion) => {
        mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: 2 } :
            { id: 3, titulo: "Vacante", procesoConcluidoAt: fecha, causaConclusion: "CANCELADA_EMPRESA",
                empresa: { usuarioId: 30, nombre_comercial: "Empresa", estatus_verificacion } });
        // ACEPTADA representa tanto ofertas RESERVADA como asignaciones CONFIRMADA.
        const terminales = [
            { ...candidato(EstatusPostulacion.ACEPTADA), id: 1 },
            { ...candidato(EstatusPostulacion.ACEPTADA), id: 2 },
            { ...candidato(EstatusPostulacion.CANCELADA), id: 3 },
            { ...candidato(EstatusPostulacion.RECHAZADA), id: 4 },
        ];
        const pendientes: EstatusPostulacion[] = [EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION];
        const postulaciones = [...terminales, candidato()];
        mocks.candidatos.mockImplementation(async (args) => {
            expect(args.where?.estatus).toEqual({ in: pendientes });
            return postulaciones.filter((post) => pendientes.includes(post.estatus));
        });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.cambio).toHaveBeenCalledTimes(1);
        expect(mocks.cambio.mock.calls[0][0]).toMatchObject({ where: { id: 11 }, data: { motivoResolucion: "CANCELADA_EMPRESA" } });
        expect(mocks.restantes).toHaveBeenCalledWith({ where: { vacanteId: 3, estatus: { in: pendientes } } });
        expect(mocks.evento.mock.calls[0][0].data).toMatchObject({ actorId: 30, actorRol: "EMPRESA", createdAt: fecha });
        expect(mocks.contactos.mock.calls[0][0].where).toMatchObject({ postulacionId: 11 });
        // Ninguna lectura/escritura de asignaciones: no revoca ni acorta la expiracion original.
        expect(mocks.asignacion).not.toHaveBeenCalled();
        expect(mocks.editarVacante).not.toHaveBeenCalled();
    });

    it("no interpreta CANCELADA_EMPRESA sin marcador formal como una conclusion", async () => {
        mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: 2 } :
            { id: 3, titulo: "Vacante", procesoConcluidoAt: null, causaConclusion: "CANCELADA_EMPRESA",
                empresa: { usuarioId: 30, nombre_comercial: "Empresa" } });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false,
            error: "Trabajo de cierre inconsistente: la vacante no tiene procesoConcluidoAt." });
        expect(mocks.progreso.mock.calls[0][0].data).toMatchObject({ estado: "ERROR" });
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
        expect(mocks.editarVacante).not.toHaveBeenCalled();
    });

    it("no inicia una transaccion sin trabajo", async () => {
        mocks.ruta.mockResolvedValue([]);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false });
        expect(mocks.transaccion).not.toHaveBeenCalled();
    });

    it("omite una vacante que ya no existe", async () => {
        mocks.vacante.mockResolvedValue(null);
        await procesarLoteCierreVacante();
        expect(mocks.trabajo).not.toHaveBeenCalled();
        expect(mocks.progreso).not.toHaveBeenCalled();
    });

    it.each(["COMPLETADO", "ERROR"])("no procesa un trabajo actualmente %s", async (estado) => {
        mocks.trabajo.mockResolvedValueOnce(trabajo).mockResolvedValueOnce({ ...trabajo, estado });
        await procesarLoteCierreVacante();
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.progreso).not.toHaveBeenCalled();
    });

    it("bloquea vacante, candidatos ordenados y trabajo antes de leer y resolver el lote fresco", async () => {
        const post = candidato();
        mocks.candidatos.mockResolvedValueOnce([post]).mockResolvedValueOnce([{ ...post, version: 8, estatus: EstatusPostulacion.EN_REVISION }]);
        mocks.actualizada.mockResolvedValue({ version: 9 });
        expect(await procesarLoteCierreVacante(1000)).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.transaccion).toHaveBeenCalledTimes(1);
        expect(mocks.vacante.mock.invocationCallOrder[0]).toBeLessThan(mocks.raw.mock.invocationCallOrder[0]);
        expect(mocks.raw.mock.calls.map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE SKIP LOCKED',
            'SELECT id FROM "Vacante" WHERE id = ? FOR UPDATE SKIP LOCKED',
            'SELECT id FROM "Postulacion" WHERE id IN (?) ORDER BY id FOR UPDATE',
            'SELECT id FROM "TrabajoCierre" WHERE id = ? FOR UPDATE',
        ]);
        expect(mocks.raw.mock.invocationCallOrder[3]).toBeLessThan(mocks.candidatos.mock.invocationCallOrder[1]);
        expect(mocks.candidatos.mock.calls[0][0].take).toBe(25);
        expect(mocks.cambio).toHaveBeenCalledWith({
            where: { id: 11, vacanteId: 3, version: 8, estatus: "EN_REVISION", editableHasta: { lte: fecha } },
            data: { estatus: "RECHAZADA", motivoResolucion: "CUPO_CUBIERTO", resueltaAt: fecha, version: { increment: 1 } },
        });
        expect(mocks.evento.mock.calls[0][0].data).toMatchObject({ secuencia: 9, estatusAnterior: "EN_REVISION" });
        expect(mocks.outbox.mock.calls[0][0].data.claveDeduplicacion).toBe("rechazo-cupo:11:9");
        expect(mocks.notificacion).toHaveBeenCalledTimes(1);
        expect(mocks.revision).toHaveBeenCalledTimes(1);
        expect(mocks.contactos).toHaveBeenCalledTimes(1);
        expect(mocks.progreso).toHaveBeenCalledWith({
            where: { id: 7, vacanteId: 3, version: 4, estado: "PENDIENTE" },
            data: { estado: "COMPLETADO", version: { increment: 1 }, cursorPostulacionId: 11,
                procesadas: { increment: 1 }, ultimoError: null, updatedAt: fecha },
        });
    });

    it.each(["CUPO_CUBIERTO", "CANCELADA_EMPRESA"])("preserva la gracia sin efectos para %s y mantiene el trabajo activo", async (causa) => {
        configurarConclusion(causa);
        mocks.candidatos.mockResolvedValue([{ ...candidato(), editableHasta: new Date(fecha.getTime() + 1) }]);
        mocks.restantes.mockResolvedValue(1);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false, cursor: 11 });
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.evento).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("reinicia cursor por cualquier pendiente atrasado, aunque ya termino su gracia", async () => {
        mocks.trabajo.mockResolvedValue({ ...trabajo, cursorPostulacionId: 11 });
        mocks.restantes.mockResolvedValue(1);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false, cursor: 0 });
        expect(mocks.restantes).toHaveBeenCalledWith({ where: { vacanteId: 3,
            estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] } } });
        expect(mocks.progreso.mock.calls[0][0].data).toMatchObject({ estado: "EN_PROCESO", cursorPostulacionId: 0 });
    });

    it("no resuelve candidatos que ya no estan pendientes al releer", async () => {
        mocks.candidatos.mockResolvedValueOnce([candidato()]).mockResolvedValueOnce([]);
        await procesarLoteCierreVacante();
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.candidatos.mock.calls[1][0].where).toMatchObject({ estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] } });
    });

    it("aborta sin efectos ni progreso cuando falla el CAS de una candidatura", async () => {
        mocks.candidatos.mockResolvedValue([candidato()]);
        mocks.cambio.mockResolvedValue({ count: 0 });
        await expect(procesarLoteCierreVacante()).rejects.toThrow("La candidatura cambió");
        expect(mocks.evento).not.toHaveBeenCalled();
        expect(mocks.progreso).toHaveBeenCalledWith(expect.objectContaining({ data: {
            ultimoError: expect.stringContaining("La candidatura cambió"), updatedAt: fecha, version: { increment: 1 },
        } }));
    });

    it("propaga fallo de efectos para abortar la transaccion completa", async () => {
        mocks.candidatos.mockResolvedValue([candidato()]);
        mocks.outbox.mockRejectedValue(new Error("outbox"));
        await expect(procesarLoteCierreVacante()).rejects.toThrow("outbox");
        expect(mocks.progreso).toHaveBeenCalledWith(expect.objectContaining({ data: {
            ultimoError: "outbox", updatedAt: fecha, version: { increment: 1 },
        } }));
    });

    it("aborta si falla el CAS del progreso", async () => {
        mocks.progreso.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
        await expect(procesarLoteCierreVacante()).rejects.toThrow("El trabajo cambió");
    });

    it("no usa cursor ni version que cambiaron antes del bloqueo del trabajo", async () => {
        mocks.trabajo.mockResolvedValueOnce(trabajo).mockResolvedValueOnce({ ...trabajo, version: 5, cursorPostulacionId: 11 });
        await procesarLoteCierreVacante();
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.progreso).not.toHaveBeenCalled();
    });

    it("la siguiente llamada usa el progreso actual aunque la ruta preliminar sea la misma", async () => {
        const post = candidato();
        mocks.candidatos.mockResolvedValueOnce([post]).mockResolvedValueOnce([post]);
        mocks.restantes.mockResolvedValueOnce(1);
        expect(await procesarLoteCierreVacante(1)).toEqual({ procesados: 1, finalizado: false, cursor: 11 });
        mocks.trabajo.mockResolvedValue({ ...trabajo, estado: "EN_PROCESO", version: 5, cursorPostulacionId: 11, procesadas: 1 });
        expect(await procesarLoteCierreVacante(1)).toEqual({ procesados: 0, finalizado: true, cursor: 11 });
        expect(mocks.cambio).toHaveBeenCalledTimes(1);
        expect(mocks.candidatos.mock.calls[2][0].where).toMatchObject({ id: { gt: 11 } });
        expect(mocks.progreso.mock.calls[1][0].where).toMatchObject({ version: 5, estado: "EN_PROCESO" });
    });

    it("consulta solo 25 rutas elegibles por updatedAt, createdAt e id", async () => {
        await procesarLoteCierreVacante();
        expect(mocks.ruta).toHaveBeenCalledWith({ where: { estado: { in: ["PENDIENTE", "EN_PROCESO"] } },
            orderBy: [{ updatedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 25,
            select: { id: true, vacanteId: true } });
    });

    it("RN-NOT-09 con trabajoId la tarea diaria procesa solo ese trabajo", async () => {
        await procesarLoteCierreVacante(25, 7);
        expect(mocks.ruta).toHaveBeenCalledWith({ where: { estado: { in: ["PENDIENTE", "EN_PROCESO"] }, id: 7 },
            orderBy: [{ updatedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }], take: 25,
            select: { id: true, vacanteId: true } });
    });

    it.each(["Empresa", "Vacante"])("omite %s bloqueada y procesa otra empresa en la misma invocacion", async (tabla) => {
        mocks.ruta.mockResolvedValue([{ id: 7, vacanteId: 3 }, { id: 8, vacanteId: 4 }]);
        if (tabla === "Vacante") mocks.raw.mockResolvedValueOnce([{ id: 2 }]);
        mocks.raw.mockResolvedValueOnce([]);
        mocks.trabajo.mockResolvedValue({ ...trabajo, id: 8, vacanteId: 4 });
        mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: args.where.id! + 10 } :
            { id: args.where.id!, titulo: "Otra", procesoConcluidoAt: fecha, causaConclusion: "CUPO_CUBIERTO",
                empresa: { usuarioId: 40, nombre_comercial: "Otra empresa" } });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: true, cursor: 0 });
        expect(mocks.transaccion).toHaveBeenCalledTimes(2);
        expect(mocks.trabajo.mock.calls.every(([args]) => args.where.id === 8)).toBe(true);
        expect(mocks.progreso).toHaveBeenCalledTimes(1);
    });

    it("devuelve busy sin tomar otros bloqueos cuando todas las empresas estan ocupadas", async () => {
        mocks.raw.mockResolvedValue([]);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false, busy: true });
        expect(mocks.raw).toHaveBeenCalledTimes(1);
        expect(mocks.candidatos).not.toHaveBeenCalled();
        expect(mocks.progreso).not.toHaveBeenCalled();
    });

    it("marca un trabajo sin conclusion ERROR por CAS y permite otro trabajo", async () => {
        mocks.ruta.mockResolvedValue([{ id: 7, vacanteId: 3 }, { id: 8, vacanteId: 4 }]);
        mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: args.where.id! + 10 } :
            { id: args.where.id!, titulo: "Vacante", procesoConcluidoAt: args.where.id === 3 ? null : fecha,
                causaConclusion: "CUPO_CUBIERTO", empresa: { usuarioId: 30, nombre_comercial: "Empresa" } });
        mocks.trabajo.mockResolvedValueOnce(trabajo).mockResolvedValueOnce(trabajo)
            .mockResolvedValue({ ...trabajo, id: 8, vacanteId: 4 });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: true, cursor: 0 });
        expect(mocks.progreso.mock.calls[0][0]).toEqual({
            where: { id: 7, vacanteId: 3, estado: "PENDIENTE", version: 4, cursorPostulacionId: 0 },
            data: { estado: "ERROR", ultimoError: expect.stringContaining("procesoConcluidoAt"),
                updatedAt: fecha, version: { increment: 1 } },
        });
        expect(mocks.progreso.mock.calls[1][0].where).toMatchObject({ id: 8 });
        expect(mocks.cambio).not.toHaveBeenCalled();
    });

    it.each([null, "DESCONOCIDA", "VENCIDA"])("no inventa mensajes de cupo para causa %s", async (causaConclusion) => {
        mocks.vacante.mockImplementation(async (args) => args.select ? { empresaId: 2 } :
            { id: 3, titulo: "Vacante", procesoConcluidoAt: fecha, causaConclusion,
                empresa: { usuarioId: 30, nombre_comercial: "Empresa" } });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 0, finalizado: false,
            error: `Causa de conclusion no soportada: ${causaConclusion ?? "null"}.` });
        expect(mocks.progreso.mock.calls[0][0].data).toMatchObject({ estado: "ERROR" });
        expect(mocks.cambio).not.toHaveBeenCalled();
        expect(mocks.evento).not.toHaveBeenCalled();
        expect(mocks.notificacion).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it("no escribe ningun efecto para un trabajo ya completado en la primera relectura", async () => {
        mocks.trabajo.mockResolvedValue({ ...trabajo, estado: "COMPLETADO" });
        await procesarLoteCierreVacante();
        expect(mocks.candidatos).not.toHaveBeenCalled();
        expect(mocks.progreso).not.toHaveBeenCalled();
        expect(mocks.outbox).not.toHaveBeenCalled();
    });

    it.each([{ version: 5 }, { cursorPostulacionId: 11 }, { estado: "COMPLETADO" }, { vacanteId: 4 }])(
        "no corrompe progreso concurrente al registrar un fallo: %j", async (cambio) => {
            mocks.candidatos.mockResolvedValue([candidato()]);
            mocks.outbox.mockRejectedValue(new Error("outbox"));
            mocks.trabajo.mockResolvedValueOnce(trabajo).mockResolvedValueOnce(trabajo)
                .mockResolvedValueOnce({ ...trabajo, ...cambio });
            await expect(procesarLoteCierreVacante()).rejects.toThrow("outbox");
            expect(mocks.progreso).not.toHaveBeenCalled();
        });

    it.each(["CUPO_CUBIERTO", "CANCELADA_EMPRESA"])("registra fallo %s bajo Empresa, Vacante y Trabajo y permite reintento", async (causa) => {
        configurarConclusion(causa);
        mocks.candidatos.mockResolvedValue([candidato()]);
        mocks.outbox.mockRejectedValueOnce(new Error("outbox"));
        await expect(procesarLoteCierreVacante()).rejects.toThrow("outbox");
        expect(mocks.transaccion).toHaveBeenCalledTimes(2);
        expect(mocks.raw.mock.calls.slice(-3).map(([sql]) => sql.join("?"))).toEqual([
            'SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE SKIP LOCKED',
            'SELECT id FROM "Vacante" WHERE id = ? FOR UPDATE SKIP LOCKED',
            'SELECT id FROM "TrabajoCierre" WHERE id = ? FOR UPDATE',
        ]);
        expect(mocks.progreso.mock.calls[0][0]).toEqual({
            where: { id: 7, vacanteId: 3, version: 4, estado: "PENDIENTE", cursorPostulacionId: 0 },
            data: { ultimoError: "outbox", updatedAt: fecha, version: { increment: 1 } },
        });
        mocks.trabajo.mockResolvedValue({ ...trabajo, version: 5, ultimoError: "outbox" });
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.progreso.mock.calls[1][0].data).toMatchObject({ ultimoError: null });
    });

    it.each(["CUPO_CUBIERTO", "CANCELADA_EMPRESA"])("rota updatedAt de %s en gracia y no pierde candidatos tras cruzar el cursor", async (causa) => {
        configurarConclusion(causa);
        const post = { ...candidato(), editableHasta: new Date(fecha.getTime() + 1000) };
        mocks.candidatos.mockResolvedValueOnce([post]).mockResolvedValueOnce([post]);
        mocks.restantes.mockResolvedValue(1);
        await procesarLoteCierreVacante();
        expect(mocks.progreso.mock.calls[0][0].data).toMatchObject({ updatedAt: fecha, cursorPostulacionId: 11 });
        vi.setSystemTime(new Date(fecha.getTime() + 1001));
        mocks.trabajo.mockResolvedValue({ ...trabajo, version: 5, cursorPostulacionId: 11 });
        expect(await procesarLoteCierreVacante()).toMatchObject({ cursor: 0, finalizado: false });
        mocks.trabajo.mockResolvedValue({ ...trabajo, version: 6, cursorPostulacionId: 0 });
        mocks.candidatos.mockResolvedValue([post]);
        mocks.restantes.mockResolvedValue(0);
        expect(await procesarLoteCierreVacante()).toEqual({ procesados: 1, finalizado: true, cursor: 11 });
        expect(mocks.cambio.mock.calls[0][0].data).toMatchObject({ motivoResolucion: causa });
    });

    it.each(["CUPO_CUBIERTO", "CANCELADA_EMPRESA"])("usa la fecha posterior a todos los bloqueos para resolver gracia de %s", async (causa) => {
        configurarConclusion(causa);
        const despues = new Date(fecha.getTime() + 1000);
        const post = { ...candidato(), editableHasta: despues };
        mocks.candidatos.mockResolvedValue([post]);
        mocks.raw.mockImplementation(async (sql) => {
            if (sql.join("").includes('"TrabajoCierre"')) vi.setSystemTime(despues);
            return [{ id: 2 }];
        });
        expect(await procesarLoteCierreVacante()).toMatchObject({ procesados: 1 });
        expect(mocks.cambio.mock.calls[0][0].data).toMatchObject({ resueltaAt: despues });
        expect(mocks.evento.mock.calls[0][0].data).toMatchObject({ actorId: 30, createdAt: despues });
        expect(mocks.outbox.mock.calls[0][0].data).toMatchObject({ notBefore: despues });
    });

    it("no bloquea ni sobrescribe el trabajo si la empresa esta ocupada al registrar el fallo", async () => {
        mocks.candidatos.mockResolvedValue([candidato()]);
        mocks.outbox.mockImplementation(async () => {
            mocks.raw.mockResolvedValueOnce([]);
            throw new Error("outbox");
        });
        await expect(procesarLoteCierreVacante()).rejects.toThrow("outbox");
        expect(mocks.progreso).not.toHaveBeenCalled();
        expect(mocks.raw.mock.calls.at(-1)?.[0].join("?")).toContain('"Empresa"');
    });

    it("no oculta el fallo original si falla el CAS del registro de error", async () => {
        const consola = vi.spyOn(console, "error").mockImplementation(() => {});
        try {
            mocks.candidatos.mockResolvedValue([candidato()]);
            mocks.outbox.mockRejectedValue(new Error("outbox"));
            mocks.progreso.mockResolvedValue({ count: 0 });
            await expect(procesarLoteCierreVacante()).rejects.toThrow("outbox");
            expect(consola).toHaveBeenCalledOnce();
            expect(mocks.progreso.mock.calls[0][0].data).not.toHaveProperty("estado");
        } finally {
            consola.mockRestore();
        }
    });

    it("tras agotar abortos recuperables registra el error sin convertir el trabajo en ERROR", async () => {
        const { Prisma } = await import("@prisma/client");
        const aborto = new Prisma.PrismaClientKnownRequestError("deadlock", { code: "P2034", clientVersion: "6.19.2" });
        mocks.candidatos.mockResolvedValue([candidato()]);
        mocks.outbox.mockRejectedValue(aborto);
        const rechazo = expect(procesarLoteCierreVacante()).rejects.toBe(aborto);
        await vi.runAllTimersAsync();
        await rechazo;
        expect(mocks.transaccion).toHaveBeenCalledTimes(4);
        expect(mocks.outbox).toHaveBeenCalledTimes(3);
        expect(mocks.progreso).toHaveBeenCalledTimes(1);
        expect(mocks.progreso.mock.calls[0][0]).toEqual({
            where: { id: 7, vacanteId: 3, version: 4, estado: "PENDIENTE", cursorPostulacionId: 0 },
            data: { ultimoError: "deadlock", updatedAt: new Date(fecha.getTime() + 60), version: { increment: 1 } },
        });
    });
});
