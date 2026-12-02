// RN-EMP-01, RN-EMP-07, RN-EMP-17, RN-POS-06 (KAN-37): lo que una empresa puede hacer según su estado y si ya fue
// aprobada, y lo que ven sus candidatos. Lo usan las acciones del servidor y las pantallas, así que la pantalla solo
// ofrece lo que el servidor acepta. Sin Prisma ni servidor (solo las fechas de Chetumal): lo importan componentes del
// navegador.
import type { EstatusEmpresa, EstatusPostulacion } from "@prisma/client";
import { fechaEnChetumal, formatearFechaCalendario, plazoCumplido, sumarDias } from "@/lib/fechasChetumal";

export type EmpresaParaPermisos = {
    estatus_verificacion: EstatusEmpresa;
    primeraAprobacionAt: Date | null;
};

export type PermisosEmpresa = {
    /** Crear, reabrir, extender, editar y eliminar vacantes (RN-VAC-01). */
    gestionarVacantes: boolean;
    /** Ver a sus candidatos, sus expedientes y CV, y el contacto del seleccionado. */
    verCandidatos: boolean;
    /** Que abrir el expediente lo marque «Vista», marcar «En revisión» y rechazar. */
    avanzarCandidatos: boolean;
    /** «Cerrar vacante» (DEC-033). */
    cerrarVacante: boolean;
    /** «Seleccionada» es definitiva: solo una empresa aprobada (DEC-019). */
    seleccionar: boolean;
    /** Comentar y dar «me gusta» en comunidad (DEC-026, DEC-064). */
    interactuarEnComunidad: boolean;
};

/** La empresa ya fue aprobada alguna vez (DEC-047): solo así tiene vacantes y candidatos. */
export function yaFueAprobada(empresa: EmpresaParaPermisos): boolean {
    return empresa.estatus_verificacion === "APROBADA" || Boolean(empresa.primeraAprobacionAt);
}

/**
 * RN-EMP-07 (DEC-019, DEC-026, DEC-029, DEC-033, DEC-064):
 * - aprobada: todo;
 * - en correcciones, si ya fue aprobada: ve, abre (marca «Vista»), marca «En revisión», rechaza y cierra; no selecciona;
 * - en revisión tras reenviar sus correcciones: solo ve;
 * - suspendida: no ve candidatos ni comenta o da «me gusta»;
 * - la que nunca fue aprobada no tiene candidatos.
 * El chat queda fuera hasta P-GEN-05.
 */
export function permisosEmpresa(empresa: EmpresaParaPermisos): PermisosEmpresa {
    const estatus = empresa.estatus_verificacion;
    const aprobada = estatus === "APROBADA";
    const conHistorial = yaFueAprobada(empresa);
    const enCorrecciones = estatus === "REQUIERE_CAMBIOS" && conHistorial;
    const enRevision = estatus === "PENDIENTE" && conHistorial;
    return {
        gestionarVacantes: aprobada,
        verCandidatos: aprobada || enCorrecciones || enRevision,
        avanzarCandidatos: aprobada || enCorrecciones,
        cerrarVacante: aprobada || enCorrecciones,
        seleccionar: aprobada,
        interactuarEnComunidad: estatus !== "SUSPENDIDA",
    };
}

export type AccionConCandidatos = "ver" | "avanzar" | "cerrar" | "seleccionar";

/** El error del servidor cuando la empresa intenta algo que su estado no permite. Textos provisionales (fila 12). */
export function motivoSinPermiso(empresa: EmpresaParaPermisos, accion: AccionConCandidatos): string {
    const estatus = empresa.estatus_verificacion;
    if (estatus === "SUSPENDIDA") return "Tu cuenta está suspendida: mientras tanto no puedes ver ni responder a tus candidatos.";
    if (estatus === "PENDIENTE" && yaFueAprobada(empresa)) {
        return "Mientras la escuela revisa tu solicitud solo puedes consultar a tus candidatos.";
    }
    if (estatus === "REQUIERE_CAMBIOS" && yaFueAprobada(empresa) && accion === "seleccionar") {
        return "Mientras corriges tu información puedes marcar «En revisión», rechazar o cerrar la vacante, pero no seleccionar. Podrás hacerlo cuando la escuela apruebe tu cuenta.";
    }
    return "Solo las empresas verificadas pueden gestionar candidatos.";
}

/** DEC-026, DEC-064: el error al comentar o dar «me gusta» de una empresa suspendida. Texto provisional (fila 12). */
export const AVISO_SUSPENDIDA_EN_COMUNIDAD = "Tu cuenta está suspendida: mientras tanto no puedes comentar ni dar «me gusta».";

/** RN-POS-06: nota del modal de decisión de una empresa en correcciones. Texto provisional (fila 12). */
export const AVISO_SIN_SELECCIONAR_EN_CORRECCIONES =
    "Mientras corriges tu información no puedes seleccionar candidatos; podrás hacerlo cuando la escuela apruebe tu cuenta.";

/** RN-EMP-09 (DEC-026): días de suspensión tras los que se cierran sus postulaciones en proceso. */
export const DIAS_CIERRE_SUSPENSION = 30;

/** RN-EMP-17 (DEC-019, DEC-029): en correcciones y en revisión tras reenviarlas. Texto del spec. */
export const AVISO_EMPRESA_EN_CORRECCIONES =
    "La empresa está actualizando su información con la UT. Por ahora la vacante no recibe postulaciones; tu postulación sigue activa.";
/** RN-EMP-17 (DEC-026): suspendida. Texto del spec. */
export const AVISO_EMPRESA_SUSPENDIDA =
    "La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación se cerrará y te avisaremos.";

const EN_PROCESO: readonly EstatusPostulacion[] = ["ENVIADA", "VISTA", "EN_REVISION"];

/**
 * RN-EMP-17: el aviso neutro de una postulación en proceso cuando la empresa no puede avanzarla. Nunca lleva el motivo
 * del admin y no va a la campana ni al correo. Si la cuenta de la empresa está desactivada, manda la desactivación
 * (RN-CTA-11): sus postulaciones se cierran y no hay aviso.
 */
export function avisoEstadoEmpresa(caso: {
    estatusEmpresa: EstatusEmpresa;
    cuentaActiva: boolean;
    estatusPostulacion: EstatusPostulacion;
}): string | null {
    if (!caso.cuentaActiva || !EN_PROCESO.includes(caso.estatusPostulacion)) return null;
    if (caso.estatusEmpresa === "SUSPENDIDA") return AVISO_EMPRESA_SUSPENDIDA;
    if (caso.estatusEmpresa === "REQUIERE_CAMBIOS" || caso.estatusEmpresa === "PENDIENTE") return AVISO_EMPRESA_EN_CORRECCIONES;
    return null;
}

/**
 * HZ-54, RN-EMP-09: lo que dice el panel de la empresa suspendida sobre el plazo de 30 días. La suspensión no vence
 * sola: el plazo solo cierra las postulaciones. Textos provisionales (fila 12).
 */
export function plazoSuspension(suspendidaAt: Date | null, ahora: Date = new Date()): string {
    if (!suspendidaAt) {
        return `Si la suspensión no se levanta en ${DIAS_CIERRE_SUSPENSION} días, tus vacantes se cerrarán y Joby avisará a cada candidato en proceso.`;
    }
    const inicio = fechaEnChetumal(suspendidaAt);
    if (plazoCumplido(inicio, DIAS_CIERRE_SUSPENSION, fechaEnChetumal(ahora))) {
        return `La suspensión cumplió ${DIAS_CIERRE_SUSPENSION} días: tus vacantes se cierran y Joby avisa a cada candidato en proceso.`;
    }
    const cierre = formatearFechaCalendario(sumarDias(inicio, DIAS_CIERRE_SUSPENSION));
    return `Si la suspensión sigue el ${cierre}, ese día se cerrarán tus vacantes y Joby avisará a cada candidato en proceso.`;
}

export type AvisoVacantes = { titulo: string; texto: string };

/** HZ-54: el aviso de «Mis Vacantes» dice lo que pasa en cada estado. Textos provisionales (fila 12). */
export function avisoVacantesEmpresa(
    empresa: EmpresaParaPermisos & { suspendidaAt?: Date | null },
    ahora: Date = new Date(),
): AvisoVacantes | null {
    const conHistorial = yaFueAprobada(empresa);
    switch (empresa.estatus_verificacion) {
        case "APROBADA":
            return null;
        case "SIN_ENVIAR":
            return { titulo: "Aún no puedes publicar vacantes", texto: "Completa tu perfil y envía tu solicitud. Podrás publicar vacantes en cuanto la escuela apruebe tu cuenta." };
        case "PENDIENTE":
            return conHistorial
                ? { titulo: "La escuela está revisando tus correcciones", texto: "Tus vacantes siguen pausadas y, mientras tanto, solo puedes consultar a tus candidatos. Cuando la escuela apruebe tu cuenta, podrás reabrirlas y responderles." }
                : { titulo: "Tu solicitud está en revisión", texto: "Podrás publicar vacantes en cuanto la escuela apruebe tu cuenta." };
        case "REQUIERE_CAMBIOS":
            return conHistorial
                ? { titulo: "Tus vacantes están pausadas", texto: "La escuela te pidió correcciones. Mientras tanto puedes marcar candidatos «En revisión», rechazarlos o cerrar una vacante, pero no seleccionar. Cuando la escuela apruebe tu cuenta, podrás reabrir tus vacantes." }
                : { titulo: "Aún no puedes publicar vacantes", texto: "La escuela te pidió correcciones. Podrás publicar vacantes cuando las hagas y la escuela apruebe tu cuenta." };
        case "SUSPENDIDA":
            return { titulo: "Tu cuenta está suspendida", texto: `Tus vacantes no reciben postulaciones y no puedes ver a tus candidatos. ${plazoSuspension(empresa.suspendidaAt ?? null, ahora)}` };
        case "RECHAZADA":
            return { titulo: "Tu solicitud fue rechazada", texto: "No puedes publicar vacantes. Si tienes dudas, escríbenos desde el Centro de ayuda." };
    }
}
