import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { encodeId as encodeIdPanel } from "@/lib/utils/hash";
import {
    MOTIVO_HISTORIAL_RELACIONADO, MOTIVO_NOTIFICACIONES, estadoPermiteEliminar, historialQueImpideEliminar,
    vacantesEliminables, type EstadoVacanteParaEliminar,
} from "./vacanteEliminacion";

const mocks = vi.hoisted(() => ({
    conRelaciones: vi.fn<(sql: TemplateStringsArray, ...valores: unknown[]) => Promise<{ id: number }[]>>(),
    correos: vi.fn<(args: Prisma.OutboxEventoFindManyArgs) => Promise<{ enlace: string | null }[]>>(),
    notificaciones: vi.fn<(args: Prisma.NotificacionFindManyArgs) => Promise<{ enlace: string | null; datos: Prisma.JsonValue }[]>>(),
}));
const db = {
    $queryRaw: mocks.conRelaciones,
    outboxEvento: { findMany: mocks.correos },
    notificacion: { findMany: mocks.notificaciones },
} as unknown as Prisma.TransactionClient;

function vacante(id: number, cambios: Partial<EstadoVacanteParaEliminar> = {}): EstadoVacanteParaEliminar {
    return { id, empresaId: 19, estatus: "ABIERTA", procesoConcluidoAt: null, causaConclusion: null, cerrada_en: null, ...cambios };
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://joby.example.test");
    mocks.conRelaciones.mockResolvedValue([]);
    mocks.correos.mockResolvedValue([]);
    mocks.notificaciones.mockResolvedValue([]);
});

describe("RN-VAC-08 una vacante se elimina solo si no tiene historial (DEC-035)", () => {
    it.each([
        { estatus: "CERRADA" }, { procesoConcluidoAt: new Date() }, { causaConclusion: "CANCELADA_EMPRESA" }, { cerrada_en: new Date() },
    ] satisfies Partial<EstadoVacanteParaEliminar>[])("RN-VAC-08 conserva el historial de cierre %j", (cambios) => {
        expect(estadoPermiteEliminar(vacante(5, cambios))).toBe(false);
    });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA"])("una vacante %s sin cierre puede revisarse para eliminar", (estatus) => {
        expect(estadoPermiteEliminar(vacante(5, { estatus }))).toBe(true);
    });

    it("RN-VAC-08 una vacante con alguna relación no se elimina y ya no revisa correos ni notificaciones", async () => {
        mocks.conRelaciones.mockResolvedValue([{ id: 5 }]);

        expect(await historialQueImpideEliminar(db, [vacante(5)])).toEqual(new Map([[5, MOTIVO_HISTORIAL_RELACIONADO]]));
        expect(mocks.correos).not.toHaveBeenCalled();
        expect(mocks.notificaciones).not.toHaveBeenCalled();
    });

    it("busca cualquier fila relacionada (postulaciones aun canceladas, sin filtro de estatus) con EXISTS por vacante", async () => {
        await historialQueImpideEliminar(db, [vacante(5), vacante(6)]);
        const [sql, ...valores] = mocks.conRelaciones.mock.calls[0];
        const consulta = sql.join("?");
        for (const tabla of ["Postulacion", "AsignacionPlaza", "TrabajoCierre", "Publicacion", "SolicitudContacto", "Conversacion"]) {
            expect(consulta).toContain(`EXISTS (SELECT 1 FROM "${tabla}" r WHERE r."vacanteId" = v.id)`);
        }
        expect(consulta).not.toContain("estatus");
        expect(valores).toEqual([[5, 6]]);
    });

    it("RN-VAC-08 un correo o una notificación con el enlace exacto de la vacante impiden eliminar", async () => {
        mocks.correos.mockResolvedValue([{ enlace: "https://joby.example.test/vacantes/5" }]);
        // HZ-112: la página de candidatos lee el id con `@/lib/utils/hash`
        mocks.notificaciones.mockResolvedValue([{ enlace: `/empresa/candidatos/${encodeIdPanel(6)}`, datos: null }]);

        expect(await historialQueImpideEliminar(db, [vacante(5), vacante(6), vacante(7)])).toEqual(new Map([
            [5, MOTIVO_NOTIFICACIONES], [6, MOTIVO_NOTIFICACIONES],
        ]));
        const enlaces = mocks.correos.mock.calls[0][0].where?.enlace as { in: string[] };
        expect(enlaces.in).toEqual(expect.arrayContaining(["/vacantes/7", "https://joby.example.test/vacantes/7"]));
        expect(mocks.notificaciones.mock.calls[0][0].where).toEqual({ OR: [
            { datos: { path: ["vacanteId"], equals: 5 } }, { datos: { path: ["vacanteId"], equals: 6 } },
            { datos: { path: ["vacanteId"], equals: 7 } }, { enlace: enlaces },
        ] });
    });

    it("RN-VAC-08 una notificación con datos.vacanteId impide eliminar solo esa vacante", async () => {
        mocks.notificaciones.mockResolvedValue([{ enlace: "/mis-postulaciones", datos: { vacanteId: 7 } }]);
        expect(await historialQueImpideEliminar(db, [vacante(5), vacante(7)])).toEqual(new Map([[7, MOTIVO_NOTIFICACIONES]]));
    });

    it("revisa muchas vacantes con las mismas tres consultas", async () => {
        const muchas = Array.from({ length: 40 }, (_, i) => vacante(i + 1));
        expect((await vacantesEliminables(db, muchas)).size).toBe(40);
        expect(mocks.conRelaciones).toHaveBeenCalledOnce();
        expect(mocks.correos).toHaveBeenCalledOnce();
        expect(mocks.notificaciones).toHaveBeenCalledOnce();
    });

    it("solo revisa en la base las que no tienen historial de cierre, y sin candidatas no consulta", async () => {
        expect(await vacantesEliminables(db, [vacante(1, { estatus: "CERRADA" }), vacante(2)])).toEqual(new Set([2]));
        expect(mocks.conRelaciones.mock.calls[0].slice(1)).toEqual([[2]]);

        vi.clearAllMocks();
        expect(await vacantesEliminables(db, [vacante(1, { procesoConcluidoAt: new Date() })])).toEqual(new Set());
        expect(mocks.conRelaciones).not.toHaveBeenCalled();
    });
});
