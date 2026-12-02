import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusPostulacion, type Prisma } from "@prisma/client";
import { AutorMensaje, RolUsuario } from "@prisma/client";
import {
    CAUSA_CIERRE_EMPRESA, CAUSA_EMPRESA_SUSPENDIDA, CAUSA_RETIRO_ESCUELA, armarResolucionCierre, responderPendientesAlCerrar,
} from "./cierreVacante";

const ahora = new Date("2026-11-05T18:00:00Z");
const vacante = { id: 3, titulo: "Prácticas", causaConclusion: CAUSA_CIERRE_EMPRESA, empresa: { usuarioId: 30, nombre_comercial: "Empresa Uno" } };

function candidatura(id: number, cambios: Partial<{ estatus: EstatusPostulacion; version: number; editableHasta: Date; sinCuenta: boolean }> = {}) {
    return {
        id, vacanteId: 3, estatus: cambios.estatus ?? EstatusPostulacion.ENVIADA, version: cambios.version ?? 1,
        editableHasta: cambios.editableHasta ?? new Date(ahora.getTime() - 60_000),
        estudiante: cambios.sinCuenta ? null : {
            id: id + 100, nombre: "Ana", apellidoPaterno: "Pérez", usuarioId: id + 200,
            usuario: { id: id + 200, correo: `estudiante${id}@example.test` },
        },
    };
}

const mocks = vi.hoisted(() => ({
    ids: vi.fn(), candidaturas: vi.fn(), cambio: vi.fn(), eventos: vi.fn(), notificaciones: vi.fn(),
    correos: vi.fn(), contactos: vi.fn(), bloqueo: vi.fn(), bandeja: vi.fn(),
}));

const tx = {
    postulacion: {
        findMany: vi.fn((args: Prisma.PostulacionFindManyArgs) => (args.select ? mocks.ids(args) : mocks.candidaturas(args))),
        updateMany: mocks.cambio,
    },
    postulacionEvento: { createMany: mocks.eventos },
    notificacion: { createMany: mocks.notificaciones },
    outboxEvento: { createMany: mocks.correos },
    solicitudContacto: { updateMany: mocks.contactos },
    $queryRaw: mocks.bloqueo,
    $executeRaw: mocks.bandeja,
} as unknown as Prisma.TransactionClient;

function filas<T>(mock: ReturnType<typeof vi.fn>): T[] {
    return mock.mock.calls[0][0].data as T[];
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.cambio.mockImplementation(async ({ where }: { where: { id: { in: number[] } } }) => ({ count: where.id.in.length }));
});

describe("responderPendientesAlCerrar (RN-VAC-06, RN-POS-10, DEC-067)", () => {
    it("RN-VAC-06 bloquea las pendientes y responde a todas en bloque, también a la que sigue en su gracia", async () => {
        const enGracia = candidatura(12, { estatus: EstatusPostulacion.EN_REVISION, version: 3, editableHasta: new Date(ahora.getTime() + 60_000) });
        mocks.ids.mockResolvedValue([{ id: 11 }, { id: 12 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(11), enGracia]);

        expect(await responderPendientesAlCerrar(tx, vacante, ahora)).toBe(2);

        expect(mocks.ids).toHaveBeenCalledWith({
            where: { vacanteId: 3, estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] } }, select: { id: true }, orderBy: { id: "asc" },
        });
        expect(mocks.bloqueo.mock.calls[0][0].join("?")).toContain("FOR UPDATE");
        expect(mocks.bloqueo.mock.invocationCallOrder[0]).toBeLessThan(mocks.candidaturas.mock.invocationCallOrder[0]);
        // Una sola actualización, sin la condición de que la gracia haya terminado (DEC-067)
        expect(mocks.cambio).toHaveBeenCalledOnce();
        expect(mocks.cambio).toHaveBeenCalledWith({
            where: { id: { in: [11, 12] }, vacanteId: 3, estatus: { in: ["ENVIADA", "VISTA", "EN_REVISION"] } },
            data: { estatus: "RECHAZADA", motivoResolucion: "CANCELADA_EMPRESA", resueltaAt: ahora, version: { increment: 1 } },
        });
        // La secuencia de cada evento es su versión nueva: la leída con la fila bloqueada, más uno
        expect(filas<{ postulacionId: number; secuencia: number; estatusAnterior: string }>(mocks.eventos)).toEqual([
            expect.objectContaining({ postulacionId: 11, secuencia: 2, estatusAnterior: "ENVIADA" }),
            expect.objectContaining({ postulacionId: 12, secuencia: 4, estatusAnterior: "EN_REVISION" }),
        ]);
    });

    it("RN-POS-10 cada una queda con su mensaje, el aviso en la campana y el correo en la cola", async () => {
        mocks.ids.mockResolvedValue([{ id: 11 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(11)]);

        await responderPendientesAlCerrar(tx, vacante, ahora);

        expect(filas(mocks.eventos)[0]).toMatchObject({
            postulacionId: 11, tipo: "RECHAZADA", actorRol: "EMPRESA", actorId: 30, estatusNuevo: "RECHAZADA", createdAt: ahora,
            mensajePublico: "Convocatoria concluida: La empresa dio por concluido el proceso de selección. Tu candidatura no fue seleccionada.",
            // HZ-67: el texto del cierre es de Joby, aunque lo pida la empresa
            autorMensaje: "JOBY",
        });
        expect(filas(mocks.notificaciones)).toEqual([expect.objectContaining({
            usuarioId: 211, titulo: "Proceso de selección concluido por la empresa", enlace: "/mis-postulaciones",
        })]);
        expect(mocks.bandeja).toHaveBeenCalledOnce();
        expect(mocks.bandeja.mock.calls[0].slice(1)).toEqual([[211]]);
        expect(filas(mocks.correos)).toEqual([expect.objectContaining({
            destinatarioEmail: "estudiante11@example.test", claveDeduplicacion: "rechazo-cierre-empresa:11:2", estado: "PENDIENTE", notBefore: ahora,
        })]);
        expect(mocks.contactos).toHaveBeenCalledWith({
            where: { postulacionId: { in: [11] }, estatus: "PENDIENTE" }, data: { estatus: "EXPIRADA", respondidaAt: ahora },
        });
    });

    it("las bandejas de la campana se actualizan en una sola sentencia y en orden de usuario", async () => {
        mocks.ids.mockResolvedValue([{ id: 11 }, { id: 12 }, { id: 13 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(13), candidatura(11), candidatura(12)]);

        await responderPendientesAlCerrar(tx, vacante, ahora);

        expect(mocks.bandeja).toHaveBeenCalledOnce();
        expect(mocks.bandeja.mock.calls[0][1]).toEqual([211, 212, 213]);
    });

    it("RN-CTA-19 a una candidatura cuya cuenta ya se borró la resuelve sin avisar a nadie", async () => {
        mocks.ids.mockResolvedValue([{ id: 11 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(11, { sinCuenta: true })]);

        expect(await responderPendientesAlCerrar(tx, vacante, ahora)).toBe(1);
        expect(mocks.eventos).toHaveBeenCalledOnce();
        expect(mocks.notificaciones).not.toHaveBeenCalled();
        expect(mocks.bandeja).not.toHaveBeenCalled();
        expect(mocks.correos).not.toHaveBeenCalled();
    });

    it("lo que el estudiante canceló o la empresa decidió antes del bloqueo ya no se toca", async () => {
        mocks.ids.mockResolvedValue([{ id: 11 }, { id: 12 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(12)]);

        expect(await responderPendientesAlCerrar(tx, vacante, ahora)).toBe(1);
        expect(mocks.cambio.mock.calls[0][0].where.id).toEqual({ in: [12] });
    });

    it("sin pendientes no bloquea ni escribe", async () => {
        mocks.ids.mockResolvedValue([]);

        expect(await responderPendientesAlCerrar(tx, vacante, ahora)).toBe(0);
        expect(mocks.bloqueo).not.toHaveBeenCalled();
        expect(mocks.cambio).not.toHaveBeenCalled();
    });

    it("si alguna cambió a pesar del bloqueo, lanza el error para deshacer todo el cierre", async () => {
        mocks.ids.mockResolvedValue([{ id: 11 }, { id: 12 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(11), candidatura(12)]);
        mocks.cambio.mockResolvedValue({ count: 1 });

        await expect(responderPendientesAlCerrar(tx, vacante, ahora)).rejects.toThrow("La candidatura cambió durante el cierre.");
        expect(mocks.eventos).not.toHaveBeenCalled();
    });

    it("el número de consultas no crece con los candidatos", async () => {
        const muchas = Array.from({ length: 300 }, (_, i) => candidatura(i + 1));
        mocks.ids.mockResolvedValue(muchas.map(({ id }) => ({ id })));
        mocks.candidaturas.mockResolvedValue(muchas);

        expect(await responderPendientesAlCerrar(tx, vacante, ahora)).toBe(300);
        for (const mock of [mocks.cambio, mocks.eventos, mocks.notificaciones, mocks.bandeja, mocks.correos, mocks.contactos, mocks.bloqueo]) {
            expect(mock).toHaveBeenCalledOnce();
        }
    });
});

describe("armarResolucionCierre", () => {
    it("una causa sin textos propios es un error, no se responde con los de otra", () => {
        expect(() => armarResolucionCierre({ ...vacante, causaConclusion: "OTRA_CAUSA" })).toThrow("OTRA_CAUSA");
    });

    it("RN-VAC-12 el retiro por la escuela usa el mensaje del spec y no menciona a la empresa ni el motivo", () => {
        const resolucion = armarResolucionCierre({ ...vacante, causaConclusion: CAUSA_RETIRO_ESCUELA });
        expect(resolucion.motivo).toBe(CAUSA_RETIRO_ESCUELA);
        expect(resolucion.mensajePublico).toBe("La vacante ya no está disponible. Te invitamos a seguir postulando.");
        for (const texto of [resolucion.notificacion, resolucion.correo, resolucion.titulo, resolucion.asunto]) {
            expect(texto).not.toContain("Empresa Uno");
        }
        expect(resolucion.notificacion).toContain("Prácticas");
    });
});

describe("responderPendientesAlCerrar con el retiro por la escuela (RN-VAC-12)", () => {
    it("RN-VAC-12 el evento lo firma la escuela y su mensaje es de Joby (DEC-083)", async () => {
        mocks.ids.mockResolvedValue([{ id: 1 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(1)]);
        await responderPendientesAlCerrar(tx, { ...vacante, causaConclusion: CAUSA_RETIRO_ESCUELA }, ahora);
        const [evento] = filas<{ actorRol: RolUsuario; actorId: number | null; autorMensaje: AutorMensaje; mensajePublico: string }>(mocks.eventos);
        expect(evento).toMatchObject({
            actorRol: RolUsuario.ADMIN, actorId: null, autorMensaje: AutorMensaje.JOBY,
            mensajePublico: "La vacante ya no está disponible. Te invitamos a seguir postulando.",
        });
        const [correo] = filas<{ claveDeduplicacion: string }>(mocks.correos);
        expect(correo.claveDeduplicacion).toBe("rechazo-retiro-escuela:1:2");
    });
    it("DEC-050 (KAN-47) el cierre a los 30 días de una suspensión es automático: lo firma «Sistema»", async () => {
        mocks.ids.mockResolvedValue([{ id: 1 }]);
        mocks.candidaturas.mockResolvedValue([candidatura(1)]);
        await responderPendientesAlCerrar(tx, { ...vacante, causaConclusion: CAUSA_EMPRESA_SUSPENDIDA }, ahora);
        const [evento] = filas<{ actorRol: string; actorId: number | null }>(mocks.eventos);
        expect(evento).toMatchObject({ actorRol: "SISTEMA", actorId: null });
    });
});
