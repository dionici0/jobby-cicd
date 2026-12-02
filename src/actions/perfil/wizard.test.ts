import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), actualizar: vi.fn(), hito: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { estudiante: { update: mocks.actualizar } } }));
vi.mock("./_shared", () => ({ sincronizarHitoPerfilEstudiante: mocks.hito }));

import { guardarPaso1, guardarPaso2 } from "./wizard";
import { MENSAJE_TELEFONO_INVALIDO } from "@/lib/telefonoContacto";

const paso1 = { estado: "Quintana Roo", municipio: "Othón P. Blanco", reubicacion: "NO_DISPONIBLE" as const, tipos_contrato: ["ESTADIA" as const], bio: "Hola" };

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 9 });
    mocks.actualizar.mockResolvedValue({});
});

describe("guardarPaso1: teléfono de contacto (RN-POS-15)", () => {
    it.each([
        ["  +501  612 3456 ", "+501 612 3456"],
        ["983-123-4567", "983-123-4567"],
        ["", null],
    ])("RN-POS-15 guarda %j como %j", async (escrito, guardado) => {
        expect(await guardarPaso1({ ...paso1, telefono: escrito })).toEqual({ success: true });
        expect(mocks.actualizar).toHaveBeenCalledWith({ where: { usuarioId: 9 }, data: expect.objectContaining({ telefono: guardado }) });
    });

    it("RN-POS-15 un teléfono inválido no se guarda y dice por qué", async () => {
        expect(await guardarPaso1({ ...paso1, telefono: "12" })).toEqual({ error: MENSAJE_TELEFONO_INVALIDO });
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });

    it("un teléfono que no es texto se rechaza y no borra el guardado", async () => {
        expect(await guardarPaso1({ ...paso1, telefono: 9831234567 as unknown as string })).toEqual({ error: MENSAJE_TELEFONO_INVALIDO });
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });

    it("si no llega el teléfono, conserva el que había", async () => {
        expect(await guardarPaso1(paso1)).toEqual({ success: true });
        expect(mocks.actualizar.mock.calls[0][0].data).not.toHaveProperty("telefono");
    });
});

describe("guardarPaso2: habilidades normalizadas (DEC-089, HZ-123)", () => {
    it("HZ-123 DEC-089 guarda la forma del catálogo, sin repetidas y conservando lo escrito fuera del catálogo", async () => {
        expect(await guardarPaso2({ habilidades: ["typescript", "TypeScript", "postgresql", "Contabilidad Fiscal"], idiomas: [] })).toEqual({ success: true });
        expect(mocks.actualizar).toHaveBeenCalledWith({
            where: { usuarioId: 9 }, data: { habilidades: ["TypeScript", "PostgreSQL", "Contabilidad Fiscal"], idiomas: [] },
        });
    });

    it("DEC-039 una lista que queda vacía (o con cosas que no son texto) no se guarda", async () => {
        expect(await guardarPaso2({ habilidades: ["  ", "..."], idiomas: [] })).toEqual({ error: "Ingresa al menos una habilidad." });
        expect(await guardarPaso2({ habilidades: [7, null] as unknown as string[], idiomas: [] })).toEqual({ error: "Ingresa al menos una habilidad." });
        expect(mocks.actualizar).not.toHaveBeenCalled();
    });
});

