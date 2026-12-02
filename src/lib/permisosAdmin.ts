import { RolUsuario } from "@prisma/client";

export type AccionAdministrativa =
    | "admin.dashboard"
    | "admin.empresas.revisar"
    | "admin.empresas.aprobar"
    | "admin.empresas.rechazar"
    | "admin.empresas.suspender"
    | "admin.empresas.reactivar"
    | "admin.empresas.csf.descargar"
    | "admin.empresas.csf.revisar"
    | "admin.empresas.correo.cambiar"
    | "admin.empresas.nombre.cambiar"
    | "admin.empresas.datos.corregir"
    | "admin.moderacion.ver"
    | "admin.moderacion.resolver"
    | "admin.estudiantes.ver"
    | "admin.estudiantes.matricula.corregir"
    | "admin.cuentas.desactivar"
    | "admin.cuentas.reactivar"
    | "admin.vacantes.ver"
    | "admin.vacantes.retirar"
    | "admin.consultas.ver"
    | "admin.consultas.atender"
    | "admin.configuracion.ver"
    | "admin.configuracion.editar"
    | "admin.configuracion.admin.crear"
    | "admin.configuracion.admin.editar";

type PerfilAdministrador = {
    rol: RolUsuario;
    esSuperAdmin?: boolean;
} | null;

const PERMISOS_ADMIN: AccionAdministrativa[] = [
    "admin.dashboard",
    "admin.empresas.revisar",
    "admin.empresas.aprobar",
    "admin.empresas.rechazar",
    "admin.empresas.suspender",
    "admin.empresas.reactivar",
    "admin.empresas.csf.descargar",
    "admin.empresas.csf.revisar",
    // DEC-018, DEC-045: la escuela cambia el correo de una empresa que perdió el acceso y su nombre comercial
    "admin.empresas.correo.cambiar",
    "admin.empresas.nombre.cambiar",
    // DEC-092: ubicación y contacto, con motivo; RFC y razón social siguen por «Solicitar nuevos cambios»
    "admin.empresas.datos.corregir",
    "admin.moderacion.ver",
    "admin.moderacion.resolver",
    // DEC-045: la escuela busca estudiantes y desactiva o reactiva cuentas (RN-ADM-05, RN-ADM-09)
    "admin.estudiantes.ver",
    // RN-CTA-20 (DEC-013): la escuela corrige la matrícula con un motivo
    "admin.estudiantes.matricula.corregir",
    "admin.cuentas.desactivar",
    "admin.cuentas.reactivar",
    // DEC-046: la escuela ve todas las vacantes y retira una con un motivo (RN-ADM-06, RN-VAC-12)
    "admin.vacantes.ver",
    "admin.vacantes.retirar",
    // DEC-056 (KAN-44): la bandeja de consultas del Centro de ayuda (RN-NOT-10)
    "admin.consultas.ver",
    "admin.consultas.atender",
];

const PERMISOS_SUPERADMIN: AccionAdministrativa[] = [
    ...PERMISOS_ADMIN,
    "admin.configuracion.ver",
    "admin.configuracion.editar",
    "admin.configuracion.admin.crear",
    "admin.configuracion.admin.editar",
];

export function puedeAcceder(
    admin: PerfilAdministrador,
    accion: AccionAdministrativa,
): boolean {
    if (!admin || admin.rol !== "ADMIN") return false;
    const permitidos = admin.esSuperAdmin ? PERMISOS_SUPERADMIN : PERMISOS_ADMIN;
    return permitidos.includes(accion);
}

export function esAccionReservadaSuperAdmin(accion: AccionAdministrativa): boolean {
    return !PERMISOS_ADMIN.includes(accion);
}
