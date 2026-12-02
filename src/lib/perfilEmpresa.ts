/**
 * Cálculo de progreso del perfil empresarial (lógica compartida servidor/cliente).
 * Hito de UI: estatus APROBADA (no se revierte la barra de completado).
 */

import type { EstatusEmpresa } from "@prisma/client";

export type EmpresaParaProgreso = {
    razon_social: string | null;
    rfc: string | null;
    estado: string | null;
    municipio: string | null;
    contactoAutorizado?: boolean;
    descripcion: string | null;
    logo_url: string | null;
    fotos_empresa: string[];
    constanciaFiscalLista?: boolean;
    estatus_verificacion?: EstatusEmpresa;
};

export type ResultadoProgresoEmpresa = {
    progreso: number;
    /** Con porcentajes — barra de completar perfil (SIN_ENVIAR / REQUIERE_CAMBIOS) */
    faltantes: string[];
    /** Sin porcentajes — avisos tras aprobación */
    faltantesAlerta: string[];
};

const LABELS = {
    legales: { conPct: "Datos legales (RFC y razón social) (+10%)", sinPct: "Datos legales" },
    ubicacion: { conPct: "Ubicación (+10%)", sinPct: "Ubicación" },
    contactoAutorizado: { conPct: "Autorización para gestionar vacantes (+10%)", sinPct: "Autorización del contacto" },
    descripcion: { conPct: "Descripción de la empresa (+25%)", sinPct: "Descripción de la empresa" },
    logo: { conPct: "Logo de la empresa (+15%)", sinPct: "Logo de la empresa" },
    fotos: { conPct: "Fotos de instalaciones (+15%)", sinPct: "Fotos de instalaciones" },
    constanciaFiscal: { conPct: "Constancia fiscal en PDF (+10%)", sinPct: "Constancia fiscal en PDF" },
} as const;

/** Muestra barra / % de completar perfil (onboarding y correcciones). */
export function debeMostrarBarraProgreso(estatus: EstatusEmpresa): boolean {
    return estatus === "SIN_ENVIAR" || estatus === "REQUIERE_CAMBIOS";
}

/** Hito: cuenta verificada por UTCH. */
export function empresaAprobada(estatus: EstatusEmpresa): boolean {
    return estatus === "APROBADA";
}

export function calcularProgresoEmpresa(empresa: EmpresaParaProgreso): ResultadoProgresoEmpresa {
    let progreso = 5;
    const faltantes: string[] = [];
    const faltantesAlerta: string[] = [];

    if (empresa.razon_social && empresa.rfc) {
        progreso += 10;
    } else {
        faltantes.push(LABELS.legales.conPct);
        faltantesAlerta.push(LABELS.legales.sinPct);
    }

    if (empresa.estado && empresa.municipio) {
        progreso += 10;
    } else {
        faltantes.push(LABELS.ubicacion.conPct);
        faltantesAlerta.push(LABELS.ubicacion.sinPct);
    }

    if (empresa.contactoAutorizado || empresa.estatus_verificacion === "APROBADA") {
        progreso += 10;
    } else {
        faltantes.push(LABELS.contactoAutorizado.conPct);
        faltantesAlerta.push(LABELS.contactoAutorizado.sinPct);
    }

    if (empresa.descripcion) {
        progreso += 25;
    } else {
        faltantes.push(LABELS.descripcion.conPct);
        faltantesAlerta.push(LABELS.descripcion.sinPct);
    }

    if (empresa.logo_url) {
        progreso += 15;
    } else {
        faltantes.push(LABELS.logo.conPct);
        faltantesAlerta.push(LABELS.logo.sinPct);
    }

    if (empresa.fotos_empresa.length > 0) {
        progreso += 15;
    } else {
        faltantes.push(LABELS.fotos.conPct);
        faltantesAlerta.push(LABELS.fotos.sinPct);
    }

    const constanciaFiscalLista = empresa.estatus_verificacion === "APROBADA" || empresa.constanciaFiscalLista;
    if (constanciaFiscalLista) {
        progreso += 10;
    } else {
        faltantes.push(LABELS.constanciaFiscal.conPct);
        faltantesAlerta.push(LABELS.constanciaFiscal.sinPct);
    }

    return { progreso, faltantes, faltantesAlerta };
}

/**
 * RN-EMP-03 (DEC-028): para aprobar se exige lo mismo que para enviar (datos de verificación y perfil público), y
 * además la CSF validada. Devuelve lo que falta, sin porcentajes; vacío si se puede aprobar.
 */
export function faltantesParaAprobar(empresa: Omit<EmpresaParaProgreso, "constanciaFiscalLista" | "estatus_verificacion">, csfValidada: boolean): string[] {
    // Sin el estado: el bono de «aprobada» no aplica a quien se está revisando
    const { faltantesAlerta } = calcularProgresoEmpresa({ ...empresa, constanciaFiscalLista: true, estatus_verificacion: undefined });
    return csfValidada ? faltantesAlerta : [...faltantesAlerta, "Constancia fiscal validada"];
}

/**
 * El «!» de la lista y la ficha del admin (PM, 2026-11-29; reemplaza la columna «Salud»): lo que le falta a la empresa
 * de lo que se exige para enviar su solicitud y para aprobarla, con la misma función, así que nunca contradice al
 * sistema. No cuenta la constancia, que tiene su propia revisión, ni da por hechos los datos de una aprobada: en una
 * aprobada no debería faltar nada y, si falta, es un dato raro que conviene revisar.
 */
export function faltantesDelExpediente(empresa: Omit<EmpresaParaProgreso, "constanciaFiscalLista" | "estatus_verificacion">): string[] {
    return faltantesParaAprobar(empresa, true);
}
