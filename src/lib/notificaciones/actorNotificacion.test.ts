import { describe, expect, it } from "vitest";
import { describirActorNotificacion } from "./actorNotificacion";
import { USUARIO_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";

const activa = { estadoCuenta: "ACTIVA" as const };

function estudiante(estadoCuenta: "ACTIVA" | "DESACTIVADA" | "BAJA_SOLICITADA" | "PENDIENTE") {
    return {
        id: 20,
        estudiante: { nombre: "Ana", apellidoPaterno: "Pérez", foto_perfil_url: "https://img/ana.png", usuario: { estadoCuenta } },
        empresa: null,
    };
}

function empresa(estatus_verificacion: "APROBADA" | "SUSPENDIDA" | "PENDIENTE") {
    return {
        id: 30,
        estudiante: null,
        empresa: { nombre_comercial: "Acme", logo_url: "https://img/acme.png", estatus_verificacion, usuario: activa },
    };
}

describe("actor de una notificación", () => {
    it.each(["DESACTIVADA", "BAJA_SOLICITADA", "PENDIENTE"] as const)(
        "RN-GEN-05 un estudiante %s aparece como Usuario no disponible, sin foto", (estadoCuenta) => {
            expect(describirActorNotificacion(estudiante(estadoCuenta))).toEqual({ nombre: USUARIO_NO_DISPONIBLE, avatar: null });
        });

    it.each(["SUSPENDIDA", "PENDIENTE"] as const)(
        "RN-GEN-05 una empresa %s aparece como Usuario no disponible, sin logo", (estatus) => {
            expect(describirActorNotificacion(empresa(estatus))).toEqual({ nombre: USUARIO_NO_DISPONIBLE, avatar: null });
        });

    it("RN-GEN-05 una cuenta visible se muestra con su nombre y su foto", () => {
        expect(describirActorNotificacion(estudiante("ACTIVA"))).toEqual({ nombre: "Ana Pérez", avatar: "https://img/ana.png" });
        expect(describirActorNotificacion(empresa("APROBADA"))).toEqual({ nombre: "Acme", avatar: "https://img/acme.png" });
    });

    it("una notificación sin actor sigue sin actor", () => {
        expect(describirActorNotificacion(null)).toBeNull();
    });
});
