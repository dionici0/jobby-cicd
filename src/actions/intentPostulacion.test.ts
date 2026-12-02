import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    vacante: vi.fn(),
    crearIntencion: vi.fn(),
    leerIntencion: vi.fn(),
    sesion: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findUnique: mocks.vacante } } }));
vi.mock("@/lib/intentPostulacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/intentPostulacion")>()),
    crearIntencionPostular: mocks.crearIntencion, leerIntencionPostular: mocks.leerIntencion,
}));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { consumirRegresoAVacanteAction, iniciarIntencionPostularAction } from "./intentPostulacion";

const entrada = { vacanteId: 3, redirect: "/v/abc" };

function vacanteCon(fecha_limite: Date | null) {
    return { id: 3, empresaId: 1, estatus: "ABIERTA", fecha_limite, empresa: { estatus_verificacion: "APROBADA" } };
}

describe("iniciarIntencionPostularAction", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe.each([
        ["00:00Z", new Date("2026-11-10T00:00:00.000Z")],
        ["05:00Z", new Date("2026-11-10T05:00:00.000Z")],
    ])("RN-VAC-04 con la fecha límite guardada a las %s", (_variante, fechaLimite) => {
        it.each([
            ["a las 19:00 de Chetumal del día anterior", "2026-11-10T00:00:00.000Z"],
            ["a las 23:59 de Chetumal del día límite", "2026-11-11T04:59:00.000Z"],
        ])("acepta %s", async (_momento, ahora) => {
            vi.setSystemTime(new Date(ahora));
            mocks.vacante.mockResolvedValue(vacanteCon(fechaLimite));
            expect(await iniciarIntencionPostularAction(entrada)).toEqual({ success: true, vacanteId: 3 });
            expect(mocks.crearIntencion).toHaveBeenCalledTimes(1);
        });

        it("rechaza a las 00:00 de Chetumal del día siguiente", async () => {
            vi.setSystemTime(new Date("2026-11-11T05:00:00.000Z"));
            mocks.vacante.mockResolvedValue(vacanteCon(fechaLimite));
            expect(await iniciarIntencionPostularAction(entrada)).toEqual({ error: "La vacante ya cerró." });
            expect(mocks.crearIntencion).not.toHaveBeenCalled();
        });
    });

    it("RN-VAC-04 sin fecha límite acepta", async () => {
        vi.setSystemTime(new Date("2026-11-11T05:00:00.000Z"));
        mocks.vacante.mockResolvedValue(vacanteCon(null));
        expect(await iniciarIntencionPostularAction(entrada)).toEqual({ success: true, vacanteId: 3 });
    });
});

describe("regreso a la vacante al completar el perfil (RN-CTA-16)", () => {
    const GUARDADA = { vacanteId: 3, redirect: "/perfil-publico-empresa/a?vacante=b", expiraEn: 1_900_000_000 };

    beforeEach(() => {
        vi.resetAllMocks();
        mocks.sesion.mockResolvedValue({ userId: 7 });
    });

    it("RN-CTA-16 sin sesión la vacante guardada no es de nadie; con sesión queda ligada a la cuenta", async () => {
        mocks.vacante.mockResolvedValue(vacanteCon(null));
        mocks.sesion.mockResolvedValueOnce(null);
        await iniciarIntencionPostularAction(entrada);
        expect(mocks.crearIntencion.mock.calls[0][0]).not.toHaveProperty("usuarioId");
        await iniciarIntencionPostularAction({ ...entrada, regresarAlCompletar: true });
        expect(mocks.crearIntencion.mock.calls[1][0]).toMatchObject({ vacanteId: 3, regresarAlCompletar: true, usuarioId: 7 });
    });

    it("RN-CTA-16 cumplir la promesa la quita y conserva el vencimiento: solo la primera llamada regresa", async () => {
        mocks.leerIntencion.mockResolvedValueOnce({ ...GUARDADA, usuarioId: 7, regresarAlCompletar: true })
            .mockResolvedValueOnce({ ...GUARDADA, usuarioId: 7, regresarAlCompletar: false });
        expect(await consumirRegresoAVacanteAction()).toEqual({ regresar: true });
        expect(mocks.crearIntencion).toHaveBeenCalledWith({ ...GUARDADA, usuarioId: 7, regresarAlCompletar: false });
        expect(await consumirRegresoAVacanteAction()).toEqual({ regresar: false });
        expect(mocks.crearIntencion).toHaveBeenCalledOnce();
    });

    it.each([
        ["sin sesión", null, { ...GUARDADA, regresarAlCompletar: true }],
        ["de otra cuenta", { userId: 7 }, { ...GUARDADA, usuarioId: 8, regresarAlCompletar: true }],
        ["sin la promesa", { userId: 7 }, { ...GUARDADA, regresarAlCompletar: false }],
        ["sin vacante guardada", { userId: 7 }, null],
    ])("RN-CTA-16 %s no regresa ni toca la cookie", async (_caso, sesion, guardada) => {
        mocks.sesion.mockResolvedValue(sesion);
        mocks.leerIntencion.mockResolvedValue(guardada);
        expect(await consumirRegresoAVacanteAction()).toEqual({ regresar: false });
        expect(mocks.crearIntencion).not.toHaveBeenCalled();
    });
});
