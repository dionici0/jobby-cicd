import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(), $executeRaw: vi.fn(),
        empresa: { findUnique: vi.fn() },
        postulacion: { groupBy: vi.fn() },
        vacante: { findMany: vi.fn() },
        outboxEvento: { createMany: vi.fn() },
    };
    return { tx, empresas: vi.fn(), transaccion: vi.fn(async (operacion: (cliente: typeof tx) => Promise<unknown>) => operacion(tx)) };
});
vi.mock("@/lib/prisma", () => ({ prisma: { empresa: { findMany: mocks.empresas } } }));
vi.mock("@/lib/postulaciones/transaccion", () => ({ ejecutarTransaccionSeleccion: mocks.transaccion }));

import { claveResumen, correoResumen, enviarResumenesDePostulaciones } from "./resumenPostulaciones";

const hoy = "2026-11-23";
const corte = new Date("2026-11-23T06:05:00.000Z");
const marca = new Date("2026-11-22T06:05:00.000Z");
const presupuesto = { agotado: () => false };
const correr = () => enviarResumenesDePostulaciones({ hoy, presupuesto }, corte);

function empresa(cambios: Record<string, unknown> = {}) {
    return {
        estatus_verificacion: "APROBADA", primeraAprobacionAt: new Date("2026-01-01T00:00:00Z"), resumenPostulacionesHasta: marca,
        nombre_comercial: "Hotel Caribe", usuario: { correo: "rh@hotelcaribe.mx", estadoCuenta: "ACTIVA" }, ...cambios,
    };
}

/** Simula el índice único de `OutboxEvento.claveDeduplicacion`. */
let claves: Set<string>;

beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
    claves = new Set();
    mocks.transaccion.mockImplementation(async (operacion) => operacion(mocks.tx));
    mocks.empresas.mockResolvedValue([{ id: 19 }]);
    mocks.tx.empresa.findUnique.mockResolvedValue(empresa());
    mocks.tx.postulacion.groupBy.mockResolvedValue([{ vacanteId: 3, _count: { _all: 2 } }, { vacanteId: 5, _count: { _all: 1 } }]);
    mocks.tx.vacante.findMany.mockResolvedValue([{ id: 3, titulo: "Recepcionista" }, { id: 5, titulo: "Chef" }]);
    mocks.tx.outboxEvento.createMany.mockImplementation(async ({ data }: { data: { claveDeduplicacion: string }[] }) => {
        const nuevos = data.filter((evento) => !claves.has(evento.claveDeduplicacion));
        nuevos.forEach((evento) => claves.add(evento.claveDeduplicacion));
        return { count: nuevos.length };
    });
});
afterEach(() => { vi.unstubAllEnvs(); });

/** El instante con el que se movió la marca, o `undefined` si no se movió. */
function marcaMovida(): unknown {
    const llamada = mocks.tx.$executeRaw.mock.calls[0];
    return llamada?.[1];
}

describe("RN-NOT-03 resumen diario de postulaciones nuevas (DEC-053, KAN-43)", () => {
    it("RN-NOT-03 busca empresas activas con alguna postulación sin abrir y con la gracia terminada", async () => {
        mocks.empresas.mockResolvedValue([]);
        await correr();
        expect(mocks.empresas).toHaveBeenCalledWith({
            where: {
                id: { gt: 0 }, usuario: { estadoCuenta: "ACTIVA" },
                vacantes: { some: { postulaciones: { some: { estatus: "ENVIADA", editableHasta: { lte: corte }, estudianteId: { not: null } } } } },
            },
            select: { id: true }, orderBy: { id: "asc" }, take: 100,
        });
    });

    it("RN-NOT-03 cuenta las que terminaron su gracia desde el resumen anterior, encola un correo y mueve la marca", async () => {
        expect(await correr()).toEqual({ procesados: 1, fallidos: 0, omitidos: 0, incompleto: false });

        expect(mocks.tx.postulacion.groupBy).toHaveBeenCalledExactlyOnceWith({
            by: ["vacanteId"], _count: { _all: true },
            where: { vacante: { empresaId: 19 }, estatus: "ENVIADA", estudianteId: { not: null }, editableHasta: { lte: corte, gt: marca } },
        });
        expect(mocks.tx.outboxEvento.createMany).toHaveBeenCalledExactlyOnceWith({
            data: [{
                tipo: "RESUMEN_POSTULACIONES", postulacionId: null, destinatarioEmail: "rh@hotelcaribe.mx", destinatarioNombre: "Hotel Caribe",
                asunto: "Tienes 3 postulaciones nuevas en Joby", titulo: "Postulaciones nuevas",
                mensaje: "Recibiste 3 postulaciones nuevas que todavía no abres:\n\n• «Recepcionista»: 2\n• «Chef»: 1\n\nEntra a Joby para revisarlas.",
                enlace: "/empresa/vacantes", enlaceTexto: "Ver mis vacantes", tipoColor: "INFO",
                claveDeduplicacion: claveResumen(19, hoy), notBefore: corte, estado: "PENDIENTE",
            }],
            skipDuplicates: true,
        });
        // La marca se mueve con SQL directo, para no cambiar `updatedAt`, y nunca retrocede (revisión de KAN-43)
        const sql = mocks.tx.$executeRaw.mock.calls[0][0].join("?");
        expect(sql).toContain('UPDATE "Empresa" SET "resumenPostulacionesHasta"');
        expect(sql).toContain("GREATEST(");
        expect(marcaMovida()).toBe(corte);
    });

    it("RN-NOT-03 la primera vez (sin marca) cuenta todas las que siguen sin abrir", async () => {
        mocks.tx.empresa.findUnique.mockResolvedValue(empresa({ resumenPostulacionesHasta: null }));
        await correr();
        expect(mocks.tx.postulacion.groupBy.mock.calls[0][0].where.editableHasta).toEqual({ lte: corte });
    });

    it("RN-NOT-03 si no hubo postulaciones nuevas no manda nada, pero mueve la marca (PM, 2026-11-22)", async () => {
        mocks.tx.postulacion.groupBy.mockResolvedValue([]);
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 1, incompleto: false });
        expect(mocks.tx.outboxEvento.createMany).not.toHaveBeenCalled();
        expect(marcaMovida()).toBe(corte);
    });

    it("RN-NOT-03 RN-EMP-07 a una empresa suspendida no le llega y su marca no se mueve", async () => {
        mocks.tx.empresa.findUnique.mockResolvedValue(empresa({ estatus_verificacion: "SUSPENDIDA" }));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.postulacion.groupBy).not.toHaveBeenCalled();
        expect(mocks.tx.outboxEvento.createMany).not.toHaveBeenCalled();
        expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 a una empresa en revisión tras sus correcciones no le llega: abrirlas no las marca «Vista» (revisión de KAN-43)", async () => {
        mocks.tx.empresa.findUnique.mockResolvedValue(empresa({ estatus_verificacion: "PENDIENTE" }));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.outboxEvento.createMany).not.toHaveBeenCalled();
        expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 una segunda corrida del mismo día no encola otro correo ni mueve la marca", async () => {
        claves.add(claveResumen(19, hoy));
        expect(await correr()).toMatchObject({ procesados: 0, omitidos: 1 });
        expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 con el interruptor apagado no hace nada (INTERRUPTOR_RESUMEN_POSTULACIONES)", async () => {
        vi.stubEnv("INTERRUPTOR_RESUMEN_POSTULACIONES", "false");
        expect(await correr()).toEqual({ procesados: 0, fallidos: 0, omitidos: 0, incompleto: false });
        expect(mocks.empresas).not.toHaveBeenCalled();
    });

    it("RN-NOT-03 el correo nombra hasta 5 vacantes y dice cuántas más hay; en singular si es una", () => {
        const muchas = Array.from({ length: 7 }, (_, i) => ({ titulo: `V${i + 1}`, total: 1 }));
        expect(correoResumen(muchas).mensaje).toContain("• «V5»: 1\n• y 2 vacantes más");
        expect(correoResumen(muchas).mensaje).not.toContain("«V6»");
        expect(correoResumen([{ titulo: "Chef", total: 1 }])).toMatchObject({
            asunto: "Tienes 1 postulación nueva en Joby",
            mensaje: "Recibiste 1 postulación nueva que todavía no abres:\n\n• «Chef»: 1\n\nEntra a Joby para revisarlas.",
        });
    });
});
