import { afterEach, describe, expect, it, vi } from "vitest";
import { TipoNotificacion } from "@prisma/client";
import { TIPOS_AVISO_COMUNIDAD, TIPOS_AVISO_RETIRADOS, filtroAvisosVisibles } from "./avisosVisibles";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("avisos visibles con la comunidad apagada (RN-GEN-01)", () => {
    it("los avisos de la comunidad son todos los tipos salvo GENERAL", () => {
        expect(new Set([...TIPOS_AVISO_COMUNIDAD, TipoNotificacion.GENERAL])).toEqual(new Set(Object.values(TipoNotificacion)));
    });

    it("apagada, el filtro deja fuera sus avisos; encendida, solo los de las solicitudes de seguimiento (DEC-097)", () => {
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "");
        expect(filtroAvisosVisibles()).toEqual({ tipo: { notIn: [...TIPOS_AVISO_COMUNIDAD] } });
        vi.stubEnv("INTERRUPTOR_COMUNIDAD", "true");
        expect(filtroAvisosVisibles()).toEqual({ tipo: { notIn: ["SOLICITUD_SEGUIMIENTO", "SOLICITUD_SEGUIMIENTO_ACEPTADA"] } });
    });

    it("DEC-097 los avisos de solicitudes de seguimiento ya no se muestran nunca", () => {
        expect(TIPOS_AVISO_RETIRADOS).toEqual([TipoNotificacion.SOLICITUD_SEGUIMIENTO, TipoNotificacion.SOLICITUD_SEGUIMIENTO_ACEPTADA]);
    });
});
