import { EstatusEmpresa } from "@prisma/client";

export type TransicionEmpresa = {
    desde: EstatusEmpresa;
    hacia: EstatusEmpresa;
    actor: "EMPRESA" | "ADMIN";
};

/**
 * RN-EMP-04 (DEC-016, DEC-020, DEC-022, DEC-047, DEC-063): las únicas transiciones. Dos dependen de la historia de
 * la empresa y las revisa `accionesAdminEmpresa`: REQUIERE_CAMBIOS → SUSPENDIDA solo si ya fue aprobada, y
 * SUSPENDIDA vuelve al estado desde el que se la suspendió. Ninguna reactivación la deja en PENDIENTE.
 */
export const TRANSICIONES_PERMITIDAS: TransicionEmpresa[] = [
    { desde: "SIN_ENVIAR", hacia: "PENDIENTE", actor: "EMPRESA" },
    { desde: "REQUIERE_CAMBIOS", hacia: "PENDIENTE", actor: "EMPRESA" },
    { desde: "PENDIENTE", hacia: "REQUIERE_CAMBIOS", actor: "ADMIN" },
    { desde: "PENDIENTE", hacia: "APROBADA", actor: "ADMIN" },
    { desde: "PENDIENTE", hacia: "RECHAZADA", actor: "ADMIN" },
    { desde: "APROBADA", hacia: "REQUIERE_CAMBIOS", actor: "ADMIN" },
    { desde: "APROBADA", hacia: "SUSPENDIDA", actor: "ADMIN" },
    { desde: "REQUIERE_CAMBIOS", hacia: "SUSPENDIDA", actor: "ADMIN" },
    { desde: "SUSPENDIDA", hacia: "APROBADA", actor: "ADMIN" },
    { desde: "SUSPENDIDA", hacia: "REQUIERE_CAMBIOS", actor: "ADMIN" },
    { desde: "RECHAZADA", hacia: "REQUIERE_CAMBIOS", actor: "ADMIN" },
];

export const esTransicionValida = (desde: EstatusEmpresa, hacia: EstatusEmpresa, actor: "EMPRESA" | "ADMIN"): boolean =>
    TRANSICIONES_PERMITIDAS.some((t) => t.desde === desde && t.hacia === hacia && t.actor === actor);

/** RN-EMP-13 (DEC-016): en revisión (PENDIENTE) la empresa no edita: el admin aprueba exactamente lo que revisó. */
export const ESTADOS_EDITABLES_POR_EMPRESA: EstatusEmpresa[] = [
    "SIN_ENVIAR",
    "REQUIERE_CAMBIOS",
];

/** Datos de verificación (razón social, RFC, ubicación, contacto y CSF): antes de enviar la solicitud o en correcciones. */
export const empresaEditable = (estatus: EstatusEmpresa): boolean =>
    ESTADOS_EDITABLES_POR_EMPRESA.includes(estatus);

/**
 * RN-EMP-11 (DEC-017): la empresa aprobada también edita su perfil público (descripción, logo, banner, fotos,
 * sitio web, redes y teléfono) sin volver a revisión.
 */
export const empresaEditaPerfilPublico = (estatus: EstatusEmpresa): boolean =>
    empresaEditable(estatus) || estatus === "APROBADA";

/**
 * DEC-017, DEC-070: la aprobada reemplaza, pero no quita, el logo, la descripción y su última foto. Antes de
 * aprobarse puede quitarlos; para aprobarla se exigen (DEC-015, DEC-028).
 */
export const exigePerfilPublicoCompleto = (estatus: EstatusEmpresa): boolean => estatus === "APROBADA";

/** Lo que el admin necesita saber de una empresa para decidir qué puede hacer con ella. */
export type EstadoRevisionEmpresa = {
    estatus_verificacion: EstatusEmpresa;
    primeraAprobacionAt: Date | null;
    estatusAntesDeSuspension: EstatusEmpresa | null;
};

export type AccionesAdminEmpresa = {
    /** «Prevenir / Regresar»: de revisión a correcciones. */
    pedirCorreccion: boolean;
    rechazar: boolean;
    aprobar: boolean;
    /** «Solicitar nuevos cambios»: de aprobada a correcciones. */
    pedirCambiosAprobada: boolean;
    suspender: boolean;
    /** «Levantar suspensión» o «Reabrir solicitud» (DEC-091): a qué estado vuelve, o `null` si no aplica. */
    reactivarHacia: EstatusEmpresa | null;
};

/** DEC-063: una suspendida vuelve a su estado de origen; si no quedó guardado (datos anteriores), a APROBADA. */
export function destinoAlReactivar(empresa: EstadoRevisionEmpresa): EstatusEmpresa | null {
    if (empresa.estatus_verificacion === "RECHAZADA") return "REQUIERE_CAMBIOS";
    if (empresa.estatus_verificacion !== "SUSPENDIDA") return null;
    return empresa.estatusAntesDeSuspension === "REQUIERE_CAMBIOS" ? "REQUIERE_CAMBIOS" : "APROBADA";
}

/**
 * RN-ADM-03 (DEC-047, DEC-063, DEC-084): lo que el admin puede hacer en cada estado. Lo usan las acciones del
 * servidor y la ficha, así que la pantalla solo muestra lo que el servidor acepta.
 * - En revisión: pedir correcciones y aprobar; rechazar, solo si nunca fue aprobada (el rechazo es para la solicitud
 *   de registro: a una que ya fue aprobada se la suspende o se la desactiva).
 * - Aprobada: pedir nuevos cambios y suspender.
 * - En correcciones: suspender, solo si ya había sido aprobada.
 * - Rechazada o suspendida: reactivar.
 * - Sin enviar: nada (para sacarla está Desactivar, RN-ADM-05).
 */
export function accionesAdminEmpresa(empresa: EstadoRevisionEmpresa): AccionesAdminEmpresa {
    const estatus = empresa.estatus_verificacion;
    return {
        pedirCorreccion: estatus === "PENDIENTE",
        rechazar: estatus === "PENDIENTE" && empresa.primeraAprobacionAt === null,
        aprobar: estatus === "PENDIENTE",
        pedirCambiosAprobada: estatus === "APROBADA",
        suspender: estatus === "APROBADA" || (estatus === "REQUIERE_CAMBIOS" && empresa.primeraAprobacionAt !== null),
        reactivarHacia: destinoAlReactivar(empresa),
    };
}
