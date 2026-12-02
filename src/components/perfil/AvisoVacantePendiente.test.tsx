import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ vacante: vi.fn(), estudiante: vi.fn(), postulacion: vi.fn(), leer: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {
    vacante: { findUnique: mocks.vacante }, estudiante: { findUnique: mocks.estudiante }, postulacion: { findUnique: mocks.postulacion },
} }));
vi.mock("@/lib/intentPostulacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/intentPostulacion")>()),
    leerIntencionPostular: mocks.leer,
}));
vi.mock("./AvisoVacantePendienteCliente", () => ({ default: () => null }));

import AvisoVacantePendiente from "./AvisoVacantePendiente";

const VACANTE = "/perfil-publico-empresa/abc?vacante=xyz";
const abierta = {
    titulo: "Prácticas", estatus: "ABIERTA", fecha_limite: null,
    empresa: { nombre_comercial: "Soluciones del Caribe", estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" } },
};
const vacio = {
    id: 42, estado: null, municipio: null, bio: null, habilidades: [], foto_perfil_url: null, cvArchivoId: null,
    perfil_completado_at: null, experiencias: [], proyectos: [],
};

describe("AvisoVacantePendiente (RN-CTA-16)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
        mocks.leer.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, regresarAlCompletar: true });
        mocks.estudiante.mockResolvedValue(vacio);
        mocks.postulacion.mockResolvedValue(null);
    });

    it("RN-CTA-16 pasa la vacante guardada, lo que falta, si Joby prometió regresarlo y si el regreso es automático", async () => {
        mocks.vacante.mockResolvedValue(abierta);
        const elemento = await AvisoVacantePendiente({ usuarioId: 3 });
        expect(elemento?.props).toEqual({
            titulo: "Prácticas", empresa: "Soluciones del Caribe", destino: VACANTE, listo: false,
            // RN-POS-02: solo los requisitos para postular, no la foto ni la experiencia
            faltantes: ["Estado y municipio", "Biografía", "Al menos una habilidad", "CV"],
            regresoPendiente: true, regresarAutomaticamente: true,
        });
        expect((await AvisoVacantePendiente({ usuarioId: 3, regresarAutomaticamente: false }))?.props).toMatchObject({ regresarAutomaticamente: false });
    });

    it("RN-CTA-16 si ya se postuló a esa vacante (por ejemplo, desde otro equipo), no muestra el aviso", async () => {
        mocks.vacante.mockResolvedValue(abierta);
        mocks.postulacion.mockResolvedValue({ id: 99 });
        expect(await AvisoVacantePendiente({ usuarioId: 3 })).toBeNull();
        expect(mocks.postulacion).toHaveBeenCalledWith(expect.objectContaining({
            where: { estudianteId_vacanteId: { estudianteId: 42, vacanteId: 7 } },
        }));
    });

    it("RN-CTA-16 la vacante guardada de otra cuenta no se muestra", async () => {
        mocks.leer.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, regresarAlCompletar: true, usuarioId: 8 });
        expect(await AvisoVacantePendiente({ usuarioId: 3 })).toBeNull();
        expect(mocks.vacante).not.toHaveBeenCalled();
    });

    it.each([
        ["cerrada", { ...abierta, estatus: "CERRADA" }],
        ["de una empresa desactivada", { ...abierta, empresa: { ...abierta.empresa, usuario: { estadoCuenta: "DESACTIVADA" } } }],
        ["que ya no existe", null],
    ])("RN-CTA-16 con una vacante %s no muestra el aviso", async (_caso, vacante) => {
        mocks.vacante.mockResolvedValue(vacante);
        expect(await AvisoVacantePendiente({ usuarioId: 3 })).toBeNull();
    });

    it("sin vacante guardada no consulta nada", async () => {
        mocks.leer.mockResolvedValue(null);
        expect(await AvisoVacantePendiente({ usuarioId: 3 })).toBeNull();
        expect(mocks.vacante).not.toHaveBeenCalled();
    });
});
