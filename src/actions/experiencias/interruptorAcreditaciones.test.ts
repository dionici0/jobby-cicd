// DEC-090 (RN-GEN-01): con las acreditaciones apagadas, que es como vienen, sus acciones y su bandeja se niegan sin
// consultar la sesión ni tocar la base.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ usuario: vi.fn() }));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/actions/comunidad/helpers", () => ({ obtenerOCrearPerfilComunidad: vi.fn(), existeBloqueoBilateral: vi.fn() }));
// Cualquier lectura o escritura en la base hace fallar la prueba
vi.mock("@/lib/prisma", () => ({
    prisma: new Proxy({}, { get: (_objetivo, propiedad) => { throw new Error(`tocó la base: prisma.${String(propiedad)}`); } }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
    notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
    redirect: (destino: string) => { throw new Error(`NEXT_REDIRECT ${destino}`); },
}));
vi.mock("@/components/empresa/BandejaConfirmacionesExperiencias", () => ({ BandejaConfirmacionesExperiencias: () => null }));

import { MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import {
    obtenerSolicitudesValidacionEmpresaAction, responderConfirmacionEmpresaAction, solicitarConfirmacionEmpresaAction,
    validarExperienciaInstitucionalAction,
} from "./confirmacion";
import { obtenerEstadiasYPostulacionesAceptadasAction, otorgarInsigniaEmpresaAction, recordarAcreditacionEmpresaAction } from "./acreditaciones";
import { publicarTarjetaLogroAction } from "./publicacion";
import { crearTestimonioEstadiaAction } from "@/actions/empresas/testimonios";
import EmpresaExperienciasPage from "@/app/empresa/(dashboard)/experiencias/page";

const APAGADA = { success: false, error: MENSAJE_FUNCION_APAGADA };

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("INTERRUPTOR_ACREDITACIONES", undefined);
});
afterEach(() => {
    vi.unstubAllEnvs();
});

describe("acreditaciones e insignias apagadas (DEC-090)", () => {
    it("DEC-090 pedir, responder y validar la confirmación se niegan", async () => {
        expect(await solicitarConfirmacionEmpresaAction({ experienciaId: 1 })).toEqual(APAGADA);
        expect(await responderConfirmacionEmpresaAction({ experienciaId: 1, decision: "CONFIRMAR" })).toEqual(APAGADA);
        expect(await validarExperienciaInstitucionalAction({ experienciaId: 1 })).toEqual(APAGADA);
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 recordar a la empresa y otorgar la insignia se niegan", async () => {
        expect(await recordarAcreditacionEmpresaAction({ experienciaId: 1 })).toEqual(APAGADA);
        expect(await otorgarInsigniaEmpresaAction({ experienciaId: 1, competencias: ["Excel"] })).toEqual(APAGADA);
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 la lista de estadías y la bandeja de la empresa regresan vacías", async () => {
        expect(await obtenerEstadiasYPostulacionesAceptadasAction()).toEqual([]);
        expect(await obtenerSolicitudesValidacionEmpresaAction()).toEqual({ pendientes: [], confirmadas: [], historial: [] });
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 la tarjeta de logro no se publica aunque la comunidad esté encendida", async () => {
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "true");
        expect(await publicarTarjetaLogroAction({ experienciaId: 1 })).toEqual(APAGADA);
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 no se evalúa una estadía aunque los testimonios estén encendidos: se evalúa una acreditada", async () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "true");
        expect(await crearTestimonioEstadiaAction({
            experienciaId: 1, calidadAprendizaje: 5, apoyoTutorEmpresarial: 5, ambienteLaboral: 5, cumplimientoApoyos: 5,
            recomiendaEstadia: true, tagsSeleccionados: [],
        })).toEqual(APAGADA);
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 /empresa/experiencias responde «no encontrado»", async () => {
        await expect(EmpresaExperienciasPage()).rejects.toThrow("NEXT_NOT_FOUND");
        expect(mocks.usuario).not.toHaveBeenCalled();
    });

    it("DEC-090 con valores de apagado explícitos también se niega", async () => {
        vi.stubEnv("INTERRUPTOR_ACREDITACIONES", "apagado");
        expect(await recordarAcreditacionEmpresaAction({ experienciaId: 1 })).toEqual(APAGADA);
    });
});
