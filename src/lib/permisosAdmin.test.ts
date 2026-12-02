import { describe, expect, it } from "vitest";
import { RolUsuario } from "@prisma/client";
import { puedeAcceder, esAccionReservadaSuperAdmin } from "./permisosAdmin";

describe("permisosAdmin", () => {
    it("bloquea a usuarios sin rol ADMIN", () => {
        expect(puedeAcceder({ rol: RolUsuario.ESTUDIANTE }, "admin.dashboard")).toBe(false);
        expect(puedeAcceder({ rol: RolUsuario.EMPRESA }, "admin.dashboard")).toBe(false);
        expect(puedeAcceder(null, "admin.dashboard")).toBe(false);
    });

    it("permite acciones básicas a un ADMIN", () => {
        const admin = { rol: RolUsuario.ADMIN, esSuperAdmin: false };
        expect(puedeAcceder(admin, "admin.dashboard")).toBe(true);
        expect(puedeAcceder(admin, "admin.empresas.aprobar")).toBe(true);
        expect(puedeAcceder(admin, "admin.empresas.csf.revisar")).toBe(true);
        expect(puedeAcceder(admin, "admin.moderacion.ver")).toBe(true);
    });

    it("RN-ADM-06 cualquier admin ve las vacantes y puede retirar una (DEC-046)", () => {
        for (const esSuperAdmin of [false, true]) {
            const admin = { rol: RolUsuario.ADMIN, esSuperAdmin };
            expect(puedeAcceder(admin, "admin.vacantes.ver")).toBe(true);
            expect(puedeAcceder(admin, "admin.vacantes.retirar")).toBe(true);
        }
        expect(puedeAcceder({ rol: RolUsuario.EMPRESA }, "admin.vacantes.retirar")).toBe(false);
        expect(esAccionReservadaSuperAdmin("admin.vacantes.retirar")).toBe(false);
    });

    it("RN-EMP-16 cualquier admin cambia el correo y el nombre comercial de una empresa (DEC-045)", () => {
        for (const esSuperAdmin of [false, true]) {
            const admin = { rol: RolUsuario.ADMIN, esSuperAdmin };
            expect(puedeAcceder(admin, "admin.empresas.correo.cambiar")).toBe(true);
            expect(puedeAcceder(admin, "admin.empresas.nombre.cambiar")).toBe(true);
        }
        expect(puedeAcceder({ rol: RolUsuario.EMPRESA }, "admin.empresas.correo.cambiar")).toBe(false);
        expect(puedeAcceder({ rol: RolUsuario.EMPRESA }, "admin.empresas.nombre.cambiar")).toBe(false);
    });

    it("RN-NOT-10 cualquier admin ve la bandeja de consultas y las marca como atendidas (DEC-056)", () => {
        for (const esSuperAdmin of [false, true]) {
            const admin = { rol: RolUsuario.ADMIN, esSuperAdmin };
            expect(puedeAcceder(admin, "admin.consultas.ver")).toBe(true);
            expect(puedeAcceder(admin, "admin.consultas.atender")).toBe(true);
        }
        expect(puedeAcceder({ rol: RolUsuario.EMPRESA }, "admin.consultas.ver")).toBe(false);
        expect(puedeAcceder({ rol: RolUsuario.ESTUDIANTE }, "admin.consultas.atender")).toBe(false);
        expect(esAccionReservadaSuperAdmin("admin.consultas.atender")).toBe(false);
    });

    it("restringe configuración al SUPERADMIN", () => {
        const admin = { rol: RolUsuario.ADMIN, esSuperAdmin: false };
        expect(puedeAcceder(admin, "admin.configuracion.ver")).toBe(false);
        expect(puedeAcceder(admin, "admin.configuracion.editar")).toBe(false);
        expect(puedeAcceder(admin, "admin.configuracion.admin.crear")).toBe(false);

        const superAdmin = { rol: RolUsuario.ADMIN, esSuperAdmin: true };
        expect(puedeAcceder(superAdmin, "admin.configuracion.ver")).toBe(true);
        expect(puedeAcceder(superAdmin, "admin.configuracion.admin.editar")).toBe(true);
    });

    it("identifica acciones reservadas a superadmin", () => {
        expect(esAccionReservadaSuperAdmin("admin.configuracion.ver")).toBe(true);
        expect(esAccionReservadaSuperAdmin("admin.dashboard")).toBe(false);
        expect(esAccionReservadaSuperAdmin("admin.empresas.aprobar")).toBe(false);
    });
});
