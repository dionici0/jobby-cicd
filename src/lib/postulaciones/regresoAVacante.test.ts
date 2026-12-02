import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ estudiante: vi.fn(), leer: vi.fn(), crear: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { estudiante: { findUnique: mocks.estudiante } } }));
vi.mock("@/lib/intentPostulacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/intentPostulacion")>()),
    leerIntencionPostular: mocks.leer,
    crearIntencionPostular: mocks.crear,
}));

import { destinoTrasVerificar } from "./regresoAVacante";

const VACANTE = "/perfil-publico-empresa/abc?vacante=xyz";
const vacio = {
    estado: null, municipio: null, bio: null, habilidades: [], foto_perfil_url: null, cvArchivoId: null,
    perfil_completado_at: null, experiencias: [], proyectos: [],
};
const completo = {
    estado: "Quintana Roo", municipio: "Othón P. Blanco", bio: "Hola", habilidades: ["SQL"], foto_perfil_url: "f.jpg",
    cvArchivoId: 55, perfil_completado_at: null, experiencias: [{ id: 1 }], proyectos: [],
};

describe("destino después de verificar (RN-CTA-16, DEC-008)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.leer.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, regresarAlCompletar: false });
    });

    it("RN-CTA-16 quien se registró desde una vacante va a completar su perfil, y Joby promete regresarlo", async () => {
        mocks.estudiante.mockResolvedValue(vacio);
        expect(await destinoTrasVerificar(3)).toBe("/perfil");
        // La vacante queda ligada a la cuenta que la verificó
        expect(mocks.crear).toHaveBeenCalledWith({ vacanteId: 7, redirect: VACANTE, regresarAlCompletar: true, usuarioId: 3 });
    });

    it("RN-CTA-16 si su perfil ya tiene lo necesario, va directo a la vacante", async () => {
        mocks.estudiante.mockResolvedValue(completo);
        expect(await destinoTrasVerificar(3)).toBe(VACANTE);
        expect(mocks.crear).not.toHaveBeenCalled();
    });

    it("RN-POS-02 con lo básico (sin foto ni experiencia) ya está listo y va directo a la vacante", async () => {
        mocks.estudiante.mockResolvedValue({ ...completo, foto_perfil_url: null, experiencias: [] });
        expect(await destinoTrasVerificar(3)).toBe(VACANTE);
    });

    it("RN-POS-02 haber llegado al 100% alguna vez ya no cuenta como listo (DEC-039)", async () => {
        mocks.estudiante.mockResolvedValue({ ...vacio, perfil_completado_at: new Date("2026-10-01") });
        expect(await destinoTrasVerificar(3)).toBe("/perfil");
    });

    it("RN-POS-02 solo pide a la base los campos de los requisitos", async () => {
        mocks.estudiante.mockResolvedValue(completo);
        await destinoTrasVerificar(3);
        expect(mocks.estudiante).toHaveBeenCalledWith({
            where: { usuarioId: 3 }, select: { estado: true, municipio: true, bio: true, habilidades: true, cvArchivoId: true },
        });
    });

    it("RN-CTA-16 sin vacante guardada no cambia el destino", async () => {
        mocks.leer.mockResolvedValue(null);
        expect(await destinoTrasVerificar(3)).toBeNull();
        expect(mocks.estudiante).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 la vacante guardada de otra cuenta (un equipo compartido) se ignora", async () => {
        mocks.leer.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, usuarioId: 8 });
        expect(await destinoTrasVerificar(3)).toBeNull();
        expect(mocks.crear).not.toHaveBeenCalled();
    });

    it("RN-CTA-09 una vacante guardada con una ruta no permitida se ignora", async () => {
        mocks.leer.mockResolvedValue({ vacanteId: 7, redirect: "https://otro.example/v/abc" });
        expect(await destinoTrasVerificar(3)).toBeNull();
    });
});
