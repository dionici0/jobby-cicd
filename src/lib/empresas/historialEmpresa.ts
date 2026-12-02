import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
    ACCION_CUENTA_DESACTIVADA, ACCION_CUENTA_REACTIVADA, OBJETIVO_EMPRESA, quienEnBitacora,
} from "@/lib/cuentas/bitacora";
import {
    ACCION_CORREO_CAMBIADO, ACCION_CSF_BORRADA_SIN_ENVIAR, ACCION_CSF_DESCARGADA, ACCION_CSF_REVISADA, ACCION_EMPRESA_APROBADA,
    ACCION_EMPRESA_CORRECCIONES_PEDIDAS, ACCION_EMPRESA_REACTIVADA, ACCION_EMPRESA_RECHAZADA, ACCION_EMPRESA_SUSPENDIDA,
    ACCION_DATOS_EMPRESA_CORREGIDOS, ACCION_NOMBRE_COMERCIAL_CAMBIADO, ACCION_PERFIL_PUBLICO_EDITADO, ACCION_SOLICITUD_ENVIADA,
} from "./accionesBitacora";
import { CAMPOS_CORRECCION } from "./correccionDatosCampos";

// RN-EMP-12, RN-EMP-16, RN-ADM-07 (DEC-021, DEC-050): el historial de la cuenta de una empresa, para su ficha en el
// panel. Vive en la bitácora (`BitacoraAdmin`): no se sobrescribe. No hay pantalla de toda la bitácora (PM, 2026-11-22).

const ACCIONES_HISTORIAL = [
    ACCION_CORREO_CAMBIADO, ACCION_NOMBRE_COMERCIAL_CAMBIADO, ACCION_CSF_REVISADA, ACCION_CSF_DESCARGADA, ACCION_CSF_BORRADA_SIN_ENVIAR,
    ACCION_SOLICITUD_ENVIADA, ACCION_EMPRESA_APROBADA, ACCION_EMPRESA_CORRECCIONES_PEDIDAS, ACCION_EMPRESA_RECHAZADA,
    ACCION_EMPRESA_SUSPENDIDA, ACCION_EMPRESA_REACTIVADA, ACCION_CUENTA_DESACTIVADA, ACCION_CUENTA_REACTIVADA,
    ACCION_DATOS_EMPRESA_CORREGIDOS,
];
// Las descargas de la CSF también cuentan; con 100 caben varios ciclos de revisión sin esconder los cambios
export const LIMITE_HISTORIAL_EMPRESA = 100;
// DEC-092: las ediciones del perfil público (cada foto cuenta) van aparte, para no sacar de la ficha lo demás
export const LIMITE_EDICIONES_PERFIL = 30;

export type RegistroHistorialEmpresa = {
    id: number;
    fecha: Date;
    quien: string;
    titulo: string;
    detalle: string | null;
    motivo: string | null;
};

function campo(valor: Prisma.JsonValue | null, nombre: string): string | null {
    if (!valor || typeof valor !== "object" || Array.isArray(valor)) return null;
    const dato = valor[nombre];
    return typeof dato === "string" ? dato : null;
}

const RESULTADO_CSF: Record<string, string> = {
    VALIDADA: "Coincide con el expediente",
    CORRECCION_REQUERIDA: "No coincide: se pidió corregir",
};

const ETIQUETA_ESTATUS: Record<string, string> = {
    SIN_ENVIAR: "Sin enviar", PENDIENTE: "En revisión", REQUIERE_CAMBIOS: "Requiere cambios", APROBADA: "Aprobada",
    RECHAZADA: "Rechazada", SUSPENDIDA: "Suspendida",
};
const ETIQUETA_ESTADO_CUENTA: Record<string, string> = { ACTIVA: "Activa", DESACTIVADA: "Desactivada" };

const TITULO_CAMBIO_ESTADO: Record<string, string> = {
    [ACCION_SOLICITUD_ENVIADA]: "Solicitud enviada a revisión",
    [ACCION_EMPRESA_APROBADA]: "Aprobación",
    [ACCION_EMPRESA_CORRECCIONES_PEDIDAS]: "Correcciones pedidas",
    [ACCION_EMPRESA_RECHAZADA]: "Rechazo",
    [ACCION_EMPRESA_SUSPENDIDA]: "Suspensión",
    [ACCION_EMPRESA_REACTIVADA]: "Reactivación",
};

// DEC-092: cómo se nombra cada dato del perfil público en el historial
const CAMPOS_PERFIL: Record<string, string> = {
    descripcion: "Descripción", sitioWeb: "Sitio web", linkedin: "LinkedIn", facebook: "Facebook", telefono: "Teléfono",
    logo: "Logo", banner: "Banner", fotos: "Fotos",
};
const LARGO_MAXIMO_VALOR = 60;

function valorLegible(valor: Prisma.JsonValue | undefined): string {
    if (valor === null || valor === undefined || valor === "") return "sin dato";
    const texto = String(valor);
    return texto.length > LARGO_MAXIMO_VALOR ? `«${texto.slice(0, LARGO_MAXIMO_VALOR)}…»` : `«${texto}»`;
}

function objeto(valor: Prisma.JsonValue | null): Prisma.JsonObject {
    return valor && typeof valor === "object" && !Array.isArray(valor) ? valor : {};
}

/** DEC-092: «Municipio: «A» → «B»», un dato por línea, de lo que corrigió el admin. */
function detalleCorreccion(antes: Prisma.JsonValue | null, despues: Prisma.JsonValue | null): string {
    const previo = objeto(antes);
    const nuevo = objeto(despues);
    const lineas = (Object.keys(CAMPOS_CORRECCION) as (keyof typeof CAMPOS_CORRECCION)[])
        .filter((campoCorregido) => campoCorregido in nuevo)
        .map((campoCorregido) => `${CAMPOS_CORRECCION[campoCorregido]}: ${valorLegible(previo[campoCorregido])} → ${valorLegible(nuevo[campoCorregido])}`);
    if (nuevo.contactoConfirmadoPorAdmin === true) lineas.push("El admin confirmó con la empresa a la nueva persona de contacto");
    return lineas.join(" · ");
}

/** DEC-092: qué cambió del perfil público; en las imágenes, el inicio de su huella. */
function detallePerfil(antes: Prisma.JsonValue | null, despues: Prisma.JsonValue | null): string {
    const previo = objeto(antes);
    const nuevo = objeto(despues);
    const huella = (valor: Prisma.JsonValue | undefined) => (typeof valor === "string" ? `huella ${valor.slice(0, 12)}…` : "quitado");
    const partes: string[] = [];
    if (typeof nuevo.fotoAgregada === "string") partes.push(`Foto agregada (${huella(nuevo.fotoAgregada)})`);
    if (typeof nuevo.fotoQuitada === "string") partes.push(`Foto quitada (${huella(nuevo.fotoQuitada)})`);
    for (const nombre of ["logo", "banner"]) {
        if (nombre in nuevo) partes.push(`${CAMPOS_PERFIL[nombre]}: ${nuevo[nombre] === null ? "quitado" : `nuevo (${huella(nuevo[nombre])})`}`);
    }
    for (const nombre of ["descripcion", "sitioWeb", "linkedin", "facebook", "telefono"]) {
        if (nombre in nuevo) partes.push(`${CAMPOS_PERFIL[nombre]}: ${valorLegible(previo[nombre])} → ${valorLegible(nuevo[nombre])}`);
    }
    return partes.join(" · ");
}

/** «Antes → después» de un estado guardado en la bitácora. */
function transicion(antes: Prisma.JsonValue | null, despues: Prisma.JsonValue | null, campoEstado: string, etiquetas: Record<string, string>) {
    const de = campo(antes, campoEstado);
    const a = campo(despues, campoEstado);
    if (!de && !a) return null;
    return `${de ? (etiquetas[de] ?? de) : "—"} → ${a ? (etiquetas[a] ?? a) : "—"}`;
}

/** Textos provisionales (filas 13 y 22 de «Detalles por definir»). */
function describir(accion: string, antes: Prisma.JsonValue | null, despues: Prisma.JsonValue | null) {
    const tituloEstado = TITULO_CAMBIO_ESTADO[accion];
    if (tituloEstado) {
        const pidioCsf = despues && typeof despues === "object" && !Array.isArray(despues) && despues.csfNueva === true;
        const estados = transicion(antes, despues, "estatus", ETIQUETA_ESTATUS);
        return { titulo: tituloEstado, detalle: [estados, pidioCsf ? "Se pidió una constancia nueva" : null].filter(Boolean).join(" · ") || null };
    }
    switch (accion) {
        case ACCION_CUENTA_DESACTIVADA:
            return { titulo: "Cuenta desactivada", detalle: transicion(antes, despues, "estadoCuenta", ETIQUETA_ESTADO_CUENTA) };
        case ACCION_CUENTA_REACTIVADA:
            return { titulo: "Cuenta reactivada", detalle: transicion(antes, despues, "estadoCuenta", ETIQUETA_ESTADO_CUENTA) };
        case ACCION_CORREO_CAMBIADO:
            return { titulo: "Cambio de correo", detalle: `${campo(antes, "correo") ?? "—"} → ${campo(despues, "correo") ?? "—"}` };
        case ACCION_NOMBRE_COMERCIAL_CAMBIADO:
            return { titulo: "Cambio de nombre comercial", detalle: `${campo(antes, "nombreComercial") ?? "—"} → ${campo(despues, "nombreComercial") ?? "—"}` };
        case ACCION_CSF_REVISADA: {
            const resultado = campo(despues, "resultado");
            const textoResultado = resultado ? (RESULTADO_CSF[resultado] ?? resultado) : null;
            // Si no coincidió, la empresa pasó a correcciones en la misma acción (KAN-47)
            const estados = campo(despues, "estatus") ? transicion(antes, despues, "estatus", ETIQUETA_ESTATUS) : null;
            // DEC-092: la huella (SHA-256) prueba cuál PDF se revisó; se muestra el inicio, como los commits
            const huella = campo(despues, "sha256");
            return {
                titulo: "Revisión de la constancia fiscal",
                detalle: [textoResultado, estados, huella ? `Huella ${huella.slice(0, 12)}…` : null].filter(Boolean).join(" · ") || null,
            };
        }
        case ACCION_DATOS_EMPRESA_CORREGIDOS:
            return { titulo: "Corrección de ubicación o contacto", detalle: detalleCorreccion(antes, despues) || null };
        case ACCION_PERFIL_PUBLICO_EDITADO:
            return { titulo: "Edición del perfil público", detalle: detallePerfil(antes, despues) || null };
        case ACCION_CSF_DESCARGADA:
            return {
                titulo: campo(despues, "version") === "validada" ? "Descarga de la constancia validada" : "Descarga de la constancia fiscal",
                detalle: null,
            };
        default:
            return { titulo: "Constancia fiscal borrada", detalle: "No se envió a revisión en 30 días." };
    }
}

const SELECT_HISTORIAL = {
    id: true, createdAt: true, accion: true, actorTipo: true, actorNombre: true, motivo: true, antes: true, despues: true,
    admin: { select: { nombre: true, apellidoPaterno: true } },
} satisfies Prisma.BitacoraAdminSelect;
const MAS_NUEVO_PRIMERO = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.BitacoraAdminOrderByWithRelationInput[];

export async function historialEmpresa(empresaId: number): Promise<RegistroHistorialEmpresa[]> {
    const deLaEmpresa = { objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresaId };
    const [cuenta, ediciones] = await Promise.all([
        prisma.bitacoraAdmin.findMany({
            where: { ...deLaEmpresa, accion: { in: ACCIONES_HISTORIAL } },
            orderBy: MAS_NUEVO_PRIMERO, take: LIMITE_HISTORIAL_EMPRESA, select: SELECT_HISTORIAL,
        }),
        prisma.bitacoraAdmin.findMany({
            where: { ...deLaEmpresa, accion: ACCION_PERFIL_PUBLICO_EDITADO },
            orderBy: MAS_NUEVO_PRIMERO, take: LIMITE_EDICIONES_PERFIL, select: SELECT_HISTORIAL,
        }),
    ]);
    const registros = [...cuenta, ...ediciones]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id);
    return registros.map((r) => ({
        id: r.id,
        fecha: r.createdAt,
        quien: quienEnBitacora(r),
        ...describir(r.accion, r.antes, r.despues),
        motivo: r.motivo,
    }));
}
