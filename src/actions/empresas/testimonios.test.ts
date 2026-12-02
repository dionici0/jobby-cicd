import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta, EstatusEmpresa } from "@prisma/client";
import { AVISO_CUENTA_NO_DISPONIBLE, EMPRESA_VISIBLE, ESTUDIANTE_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    getUsuarioAutenticado: vi.fn(),
    findTestimonios: vi.fn(),
    findTestimonio: vi.fn(),
    crearTestimonio: vi.fn(),
    findExperiencias: vi.fn(),
    findExperiencia: vi.fn(),
    findFrases: vi.fn(),
    revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.getUsuarioAutenticado }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        testimonioEmpresa: {
            findMany: mocks.findTestimonios,
            findFirst: mocks.findTestimonio,
            create: mocks.crearTestimonio,
        },
        experienciaEstudiante: { findMany: mocks.findExperiencias, findUnique: mocks.findExperiencia },
        catalogoFrasesTestimonio: { findMany: mocks.findFrases },
    },
}));

import {
    crearTestimonioEstadiaAction,
    obtenerCatalogoFrasesAction,
    obtenerMiTestimonioParaEmpresaAction,
    obtenerMisExperienciasParaEvaluarAction,
    obtenerTestimoniosEmpresaAction,
} from "./testimonios";

const ESTUDIANTE_ID = 2;

function experienciaFixture(empresa: { estatus_verificacion: EstatusEmpresa; usuario: { estadoCuenta: EstadoCuenta } }) {
    return {
        id: 30,
        estudianteId: ESTUDIANTE_ID,
        empresaId: 4,
        estatusConfirmacion: "CONFIRMADA_EMPRESA",
        empresa: { id: 4, ...empresa },
    };
}

const ENTRADA_TESTIMONIO = {
    experienciaId: 30,
    calidadAprendizaje: 5,
    apoyoTutorEmpresarial: 4,
    ambienteLaboral: 5,
    cumplimientoApoyos: 4,
    recomiendaEstadia: true,
    tagsSeleccionados: ["frase-1"],
};

describe("testimonios de empresa", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    beforeEach(() => {
        vi.clearAllMocks();
        // Las pruebas de visibilidad corren con los testimonios encendidos (DEC-085: vienen apagados)
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "true");
        mocks.getUsuarioAutenticado.mockResolvedValue({ id: 1, estudiante: { id: ESTUDIANTE_ID } });
        mocks.findTestimonios.mockResolvedValue([]);
        mocks.findExperiencias.mockResolvedValue([]);
        mocks.findFrases.mockResolvedValue([{ id: "frase-1", texto: "Aprendí mucho", polaridad: "POSITIVA", activo: true }]);
        mocks.findTestimonio.mockResolvedValue(null);
        mocks.crearTestimonio.mockResolvedValue({ id: 99 });
    });

    it("RN-GEN-05: oculta los testimonios de estudiantes que ya no se muestran", async () => {
        await obtenerTestimoniosEmpresaAction(4);

        const { where } = mocks.findTestimonios.mock.calls[0][0];
        expect(where).toMatchObject({ empresaId: 4, publicado: true, estudiante: ESTUDIANTE_VISIBLE });
    });

    it("RN-GEN-05: no ofrece evaluar a empresas que ya no se muestran", async () => {
        await obtenerMisExperienciasParaEvaluarAction();

        const { where } = mocks.findExperiencias.mock.calls[0][0];
        expect(where).toMatchObject({ estudianteId: ESTUDIANTE_ID, empresa: EMPRESA_VISIBLE });
    });

    it.each([
        ["con la cuenta desactivada", EstatusEmpresa.APROBADA, EstadoCuenta.DESACTIVADA],
        ["sin aprobar", EstatusEmpresa.PENDIENTE, EstadoCuenta.ACTIVA],
    ])("RN-GEN-05: no deja evaluar a una empresa %s", async (_caso, estatus_verificacion, estadoCuenta) => {
        mocks.findExperiencia.mockResolvedValue(experienciaFixture({ estatus_verificacion, usuario: { estadoCuenta } }));

        const resultado = await crearTestimonioEstadiaAction(ENTRADA_TESTIMONIO);

        expect(resultado).toEqual({ success: false, error: AVISO_CUENTA_NO_DISPONIBLE });
        expect(mocks.crearTestimonio).not.toHaveBeenCalled();
    });

    it("RN-GEN-05: deja evaluar a una empresa aprobada con la cuenta activa", async () => {
        mocks.findExperiencia.mockResolvedValue(experienciaFixture({
            estatus_verificacion: EstatusEmpresa.APROBADA,
            usuario: { estadoCuenta: EstadoCuenta.ACTIVA },
        }));

        const resultado = await crearTestimonioEstadiaAction(ENTRADA_TESTIMONIO);

        expect(resultado).toMatchObject({ success: true, testimonioId: 99 });
        expect(mocks.crearTestimonio).toHaveBeenCalledTimes(1);
    });

    it.each([undefined, "false"])("DEC-085 con INTERRUPTOR_TESTIMONIOS=%j no se acepta un testimonio nuevo", async (valor) => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", valor);

        const resultado = await crearTestimonioEstadiaAction(ENTRADA_TESTIMONIO);

        expect(resultado).toEqual({ success: false, error: "Esta función no está disponible." });
        expect(mocks.getUsuarioAutenticado).not.toHaveBeenCalled();
        expect(mocks.crearTestimonio).not.toHaveBeenCalled();
    });

    it("DEC-085 con el interruptor apagado las demás acciones de testimonios no consultan la base", async () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", undefined);

        expect(await obtenerCatalogoFrasesAction()).toEqual({ success: false, error: "Esta función no está disponible.", frases: [] });
        expect(await obtenerMiTestimonioParaEmpresaAction(4)).toEqual({ success: false, testimonio: null });
        expect(await obtenerMisExperienciasParaEvaluarAction()).toEqual({ success: false, error: "Esta función no está disponible." });
        expect(mocks.getUsuarioAutenticado).not.toHaveBeenCalled();
        expect(mocks.findFrases).not.toHaveBeenCalled();
        expect(mocks.findTestimonio).not.toHaveBeenCalled();
        expect(mocks.findExperiencias).not.toHaveBeenCalled();
    });

    it("DEC-085 con el interruptor apagado no se lee ni se muestra ningún testimonio", async () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", undefined);

        const resultado = await obtenerTestimoniosEmpresaAction(4);

        expect(resultado).toMatchObject({ success: true, testimonios: [], estadisticas: { total: 0 } });
        expect(mocks.findTestimonios).not.toHaveBeenCalled();
    });
});
