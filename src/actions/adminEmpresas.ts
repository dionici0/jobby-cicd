"use server"

import { getSession } from "@/lib/session"
import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { huellaConstancia } from "@/lib/empresas/constanciaValidada"
import { puedeAcceder, type AccionAdministrativa } from "@/lib/permisosAdmin"
import type { Empresa, EstatusEmpresa, Prisma } from "@prisma/client"
import { bloquearCuentaActor, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { accionesAdminEmpresa, esTransicionValida } from "@/lib/transicionesEmpresa"
import { faltantesParaAprobar } from "@/lib/perfilEmpresa"
import {
    MAX_CARACTERES_ASUNTO_REVISION, MAX_CARACTERES_MOTIVO_REVISION, avisoCambiosAprobada, avisoDiscrepancia, avisoReactivacion,
    avisoRechazo, avisoSuspension, type AvisoRevision,
} from "@/lib/empresas/textosRevision"
import { ACTOR_ADMIN, OBJETIVO_EMPRESA, nombreDeAdmin, registrarEnBitacora } from "@/lib/cuentas/bitacora"
import { avisarEnCampana } from "@/lib/notificaciones/avisos"
import {
    ACCION_CSF_REVISADA, ACCION_EMPRESA_APROBADA, ACCION_EMPRESA_CORRECCIONES_PEDIDAS, ACCION_EMPRESA_REACTIVADA,
    ACCION_EMPRESA_RECHAZADA, ACCION_EMPRESA_SUSPENDIDA,
} from "@/lib/empresas/accionesBitacora"
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento"

type AdminConPermiso = {
    id: number;
    esSuperAdmin: boolean;
    /** Su nombre hoy: queda en la bitácora y en el historial de mensajes (KAN-47). */
    nombre: string | null;
}

async function conEmpresaAdmin<T>(empresaId: number, accion: AccionAdministrativa, operacion: (tx: Prisma.TransactionClient, admin: AdminConPermiso, empresa: Empresa) => Promise<T>) {
    const session = await getSession();
    if (!session) throw new ErrorProcesoSeleccion("No autorizado.");
    return ejecutarTransaccionSeleccion(async (tx) => {
        const usuario = await bloquearCuentaActor(tx, { usuarioId: session.userId, rol: "ADMIN", exigirVerificado: false });
        if (!usuario.admin || !puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, accion)) {
            throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
        }
        const perfil = await tx.admin.findUnique({ where: { id: usuario.admin.id }, select: { nombre: true, apellidoPaterno: true } });
        // La cuenta de la empresa va antes que su Empresa, como en la desactivación y la baja (`bloquearCuentaCascada`):
        // el aviso de la campana apunta a su cuenta y tomarla al final cruzaría bloqueos con ellas (revisión de KAN-43)
        const ruta = await tx.empresa.findUnique({ where: { id: empresaId }, select: { usuarioId: true } });
        if (!ruta) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.usuarioId} FOR SHARE`;
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
        const empresa = await tx.empresa.findUnique({ where: { id: empresaId } });
        if (!empresa) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        return operacion(tx, { ...usuario.admin, nombre: nombreDeAdmin(perfil) }, empresa);
    });
}

async function actualizarEmpresa(tx: Prisma.TransactionClient, empresa: Empresa, data: Prisma.EmpresaUpdateManyMutationInput) {
    if (typeof data.estatus_verificacion === "string" &&
        !esTransicionValida(empresa.estatus_verificacion, data.estatus_verificacion, "ADMIN")) {
        throw new ErrorProcesoSeleccion("No puedes realizar esta transición desde el estado actual de la empresa.");
    }
    const resultado = await tx.empresa.updateMany({ where: {
        id: empresa.id, updatedAt: empresa.updatedAt, estatus_verificacion: empresa.estatus_verificacion,
    }, data });
    if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La empresa cambió. Recarga la página e intenta de nuevo.");
}

/** RN-EMP-05: el motivo (y el asunto) los valida el servidor, no solo la pantalla. */
function validarTexto(texto: unknown, vacio: string, max: number, campo: string): string {
    const limpio = typeof texto === "string" ? texto.trim() : "";
    if (!limpio) throw new ErrorProcesoSeleccion(vacio);
    if (limpio.length > max) throw new ErrorProcesoSeleccion(`${campo} no puede pasar de ${max} caracteres.`);
    return limpio;
}

const validarMotivo = (motivo: unknown, vacio: string) => validarTexto(motivo, vacio, MAX_CARACTERES_MOTIVO_REVISION, "El motivo");

/** El motivo queda en el historial de la empresa (lo ve en su panel) y le llega por correo. */
async function registrarYAvisar(tx: Prisma.TransactionClient, empresa: Empresa, admin: AdminConPermiso, motivo: string, aviso: AvisoRevision) {
    await tx.historialComunicacion.create({
        data: {
            empresaId: empresa.id, adminId: admin.id, adminNombre: admin.nombre,
            asunto: aviso.historial.asunto, mensaje: motivo, tipo: aviso.historial.tipo,
        },
    });
    await encolarNotificacionEmpresa(tx, empresa, aviso.correo);
}

/** RN-ADM-07 (DEC-050): quién cambió el estado de la empresa, cuándo, de cuál a cuál y por qué. */
async function registrarCambioDeEstado(tx: Prisma.TransactionClient, admin: AdminConPermiso, empresa: Empresa, cambio: {
    accion: string; estatus: EstatusEmpresa; motivo: string | null; extra?: Record<string, boolean>;
}) {
    await registrarEnBitacora(tx, {
        actor: { tipo: ACTOR_ADMIN, adminId: admin.id, nombre: admin.nombre },
        accion: cambio.accion, objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresa.id, motivo: cambio.motivo,
        antes: { estatus: empresa.estatus_verificacion }, despues: { estatus: cambio.estatus, ...cambio.extra },
    });
}

const CSF_REINICIADA = { archivoBase64: null, archivoSubidoAt: null, resultado: "PENDIENTE", revisadaAt: null, revisadaPorId: null } as const;
/** Una CSF subida que nadie revisó todavía; una validada no se toca. */
const CSF_SIN_REVISAR_BORRADA = { archivoBase64: null, archivoSubidoAt: null, revisadaAt: null, revisadaPorId: null } as const;

/**
 * RN-EMP-08 (DEC-019, DEC-026): al pasar a correcciones o a suspendida, las vacantes abiertas pasan a pausadas en la
 * misma operación y dejan de recibir postulaciones. Las postulaciones no cambian. Con la empresa ya bloqueada.
 */
async function pausarVacantesAbiertas(tx: Prisma.TransactionClient, empresaId: number) {
    const rutas = await tx.vacante.findMany({ where: { empresaId, estatus: "ABIERTA" }, select: { id: true }, orderBy: { id: "asc" } });
    for (const ruta of rutas) {
        await tx.$queryRaw`SELECT id FROM "Vacante" WHERE id = ${ruta.id} AND "empresaId" = ${empresaId} FOR UPDATE`;
        const vacante = await tx.vacante.findUnique({ where: { id: ruta.id, empresaId } });
        if (!vacante || vacante.estatus !== "ABIERTA" || vacante.procesoConcluidoAt !== null) continue;
        const resultado = await tx.vacante.updateMany({
            where: { id: vacante.id, empresaId, updatedAt: vacante.updatedAt,
                estatus: vacante.estatus, procesoConcluidoAt: vacante.procesoConcluidoAt },
            data: { estatus: "PAUSADA" },
        });
        if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La vacante cambió. Recarga la página.");
    }
}

/** HZ-57: las rutas reales del panel (el Dashboard está en `/admin`). */
function revalidarPanelAdmin(empresaId: number) {
    revalidatePath("/admin");
    revalidatePath("/admin/empresas");
    revalidatePath(`/admin/empresas/${empresaId}`);
}

/** Lo que cambia cuando la empresa deja de estar aprobada o vuelve: sus vacantes, sus candidatos y el catálogo. */
function revalidarEfectosDelEstado(empresaId: number) {
    revalidarPanelAdmin(empresaId);
    revalidatePath("/empresa/inicio");
    revalidatePath("/empresa/vacantes");
    revalidatePath("/mis-postulaciones");
    revalidatePath("/inicio");
}

function mensajeError(error: unknown, alternativa: string) {
    return error instanceof ErrorProcesoSeleccion ? error.message : alternativa;
}

/**
 * RN-EMP-06 (DEC-053): cada cambio de la cuenta de la empresa le llega por correo y le deja un aviso en su campana, en
 * la misma operación (KAN-43).
 */
async function encolarNotificacionEmpresa(tx: Prisma.TransactionClient, empresa: Empresa, notificacion: {
    asunto: string;
    titulo: string;
    mensaje: string;
    tipoColor: "SUCCESS" | "WARNING" | "DANGER" | "INFO";
}) {
    const usuario = await tx.user.findUnique({ where: { id: empresa.usuarioId }, select: { correo: true } });
    if (!usuario?.correo) throw new ErrorProcesoSeleccion("No se encontró el correo de la empresa para registrar la notificación.");
    await tx.outboxEvento.create({
        data: {
            ...notificacion,
            tipo: "ESTATUS_EMPRESA",
            postulacionId: null,
            destinatarioEmail: usuario.correo,
            enlaceTexto: "Ir a mi Panel",
            enlace: `${process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'))}/login`,
            // Solo se persiste al confirmar: los reintentos de la transaccion descartan la clave anterior.
            claveDeduplicacion: `estatus-empresa:${empresa.id}:${randomUUID()}`,
            notBefore: new Date(),
            estado: "PENDIENTE",
        },
    });
    enviarCorreosAlMomento();
    await avisarEnCampana(tx, {
        usuarioId: empresa.usuarioId, titulo: notificacion.titulo, mensaje: notificacion.mensaje, enlace: "/empresa/inicio",
    });
}

export async function aprobarEmpresa(empresaId: number) {
    try {
        await conEmpresaAdmin(empresaId, "admin.empresas.aprobar", async (tx, admin, empresa) => {
            if (!accionesAdminEmpresa(empresa).aprobar) {
                throw new ErrorProcesoSeleccion("Solo puedes aprobar un expediente enviado a revisión.");
            }
            const constancia = await tx.documentoVerificacionEmpresa.findUnique({ where: { empresaId }, select: { resultado: true } });
            // RN-EMP-03 (DEC-028): lo mismo que para enviar, y la CSF validada
            const faltantes = faltantesParaAprobar(empresa, constancia?.resultado === "VALIDADA");
            if (faltantes.length > 0) {
                throw new ErrorProcesoSeleccion(`No se puede aprobar todavía. Falta: ${faltantes.join(", ")}.`);
            }

            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: "APROBADA",
                motivo_rechazo: null, // limpiamos en caso de que venga de un rechazo previo
                // DEC-047: queda que ya fue aprobada; qué admin lo hizo queda en la bitácora (DEC-050)
                primeraAprobacionAt: empresa.primeraAprobacionAt ?? new Date(),
            });
            await registrarCambioDeEstado(tx, admin, empresa, { accion: ACCION_EMPRESA_APROBADA, estatus: "APROBADA", motivo: null });
            // RN-EMP-14 (DEC-027, HZ-48): su perfil de comunidad se crea al aprobarla, no al abrir su perfil público.
            // Si ya lo tiene (por ejemplo, la aprobaron antes), no se toca.
            await tx.perfilComunidad.upsert({
                where: { empresaId },
                create: { empresaId, presenciaSocialActiva: true, permitirPropuestas: true, mostrarEnInternet: true },
                update: {},
            });
            await encolarNotificacionEmpresa(tx, empresa, {
                asunto: "¡Felicidades! Cuenta Aprobada en Joby",
                titulo: "¡Tu empresa ha sido verificada!",
                mensaje: "Nos complace informarte que tu perfil ha sido aprobado por la administración. Ya puedes comenzar a publicar vacantes y conectar con el talento de la UT Chetumal.",
                tipoColor: "SUCCESS",
            });
        });

        revalidarEfectosDelEstado(empresaId);
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al aprobar empresa") };
    }
}

/**
 * RN-EMP-12, RN-EMP-18 (DEC-020, DEC-021, DEC-092): registra el resultado de la CSF. Si coincide, se conserva como la
 * última validada (reemplaza a la anterior) y su huella queda en la bitácora; si no coincide, se borra, y en la misma
 * operación la empresa pasa a correcciones con el motivo, que queda en su historial y le llega por correo.
 */
export async function revisarConstanciaFiscal(empresaId: number, coincide: boolean, motivo?: string) {
    try {
        if (!Number.isInteger(empresaId) || empresaId < 1) return { error: "Empresa inválida." };
        if (typeof coincide !== "boolean") return { error: "Selecciona el resultado de la revisión." };
        const motivoDiscrepancia = coincide ? null : validarMotivo(motivo, "Escribe qué no coincide en la constancia.");

        await conEmpresaAdmin(empresaId, "admin.empresas.csf.revisar", async (tx, admin, empresa) => {
            const documento = await tx.documentoVerificacionEmpresa.findUnique({
                where: { empresaId },
                select: { archivoBase64: true, resultado: true, archivoSubidoAt: true },
            });

            if (!documento?.archivoBase64 || documento.resultado !== "PENDIENTE") {
                throw new ErrorProcesoSeleccion("No hay una constancia pendiente de revisión.");
            }
            if (empresa.estatus_verificacion !== "PENDIENTE") {
                throw new ErrorProcesoSeleccion("Solo puedes revisar la constancia de un expediente enviado.");
            }

            const resultadoRevision = coincide ? "VALIDADA" : "CORRECCION_REQUERIDA";
            const revisadaAt = new Date();
            const huella = huellaConstancia(documento.archivoBase64);
            const resultado = await tx.documentoVerificacionEmpresa.updateMany({
                // El documento no tiene updatedAt; fecha de subida + resultado identifican la revision.
                where: { empresaId, archivoSubidoAt: documento.archivoSubidoAt, resultado: documento.resultado },
                data: {
                    archivoBase64: null,
                    resultado: resultadoRevision,
                    revisadaAt,
                    revisadaPorId: admin.id,
                    // DEC-092: la que coincide pasa a ser la última validada; la que no, se borra sin tocar la anterior
                    ...(coincide ? {
                        validadaBase64: documento.archivoBase64, validadaSubidaAt: documento.archivoSubidoAt,
                        validadaRevisadaAt: revisadaAt, validadaSha256: huella,
                    } : {}),
                },
            });
            if (resultado.count !== 1) throw new ErrorProcesoSeleccion("La constancia cambió. Recarga la página.");
            // RN-EMP-12 (DEC-021, DEC-092): cada revisión queda en un historial que no se sobrescribe, con la huella del PDF
            // revisado. Si no coincide, la empresa pasa a correcciones: el mismo registro guarda el cambio de estado
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_ADMIN, adminId: admin.id, nombre: admin.nombre }, accion: ACCION_CSF_REVISADA,
                objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresaId, motivo: motivoDiscrepancia,
                ...(motivoDiscrepancia
                    ? { antes: { estatus: empresa.estatus_verificacion }, despues: { resultado: resultadoRevision, estatus: "REQUIERE_CAMBIOS", sha256: huella } }
                    : { despues: { resultado: resultadoRevision, sha256: huella } }),
            });

            if (motivoDiscrepancia) {
                await actualizarEmpresa(tx, empresa, { estatus_verificacion: "REQUIERE_CAMBIOS", motivo_rechazo: motivoDiscrepancia });
                await registrarYAvisar(tx, empresa, admin, motivoDiscrepancia, avisoDiscrepancia(motivoDiscrepancia));
            }
        });

        revalidarPanelAdmin(empresaId);
        revalidatePath("/empresa/inicio");
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "No se pudo registrar la revisión de la constancia.") };
    }
}

export async function rechazarEmpresa(empresaId: number, motivo: string) {
    try {
        const motivoLimpio = validarMotivo(motivo, "El motivo es obligatorio.");

        await conEmpresaAdmin(empresaId, "admin.empresas.rechazar", async (tx, admin, empresa) => {
            if (!accionesAdminEmpresa(empresa).rechazar) {
                // DEC-084: el rechazo es para la solicitud de registro; una empresa que ya fue aprobada tiene candidatos
                throw new ErrorProcesoSeleccion(empresa.primeraAprobacionAt !== null
                    ? "Esta empresa ya fue aprobada antes: no se rechaza. Regrésala a correcciones y suspéndela, o desactiva su cuenta."
                    : "Solo puedes rechazar un expediente enviado a revisión.");
            }
            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: "RECHAZADA",
                motivo_rechazo: motivoLimpio,
            });

            await tx.documentoVerificacionEmpresa.updateMany({
                where: { empresaId, resultado: "PENDIENTE" },
                data: CSF_SIN_REVISAR_BORRADA,
            });

            await registrarCambioDeEstado(tx, admin, empresa, { accion: ACCION_EMPRESA_RECHAZADA, estatus: "RECHAZADA", motivo: motivoLimpio });
            await registrarYAvisar(tx, empresa, admin, motivoLimpio, avisoRechazo(motivoLimpio));
        });

        revalidarPanelAdmin(empresaId);
        revalidatePath("/empresa/inicio");
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al rechazar empresa") };
    }
}

/** «Prevenir / Regresar»: de revisión a correcciones, con asunto y mensaje (RN-EMP-05). */
export async function solicitarCorreccion(empresaId: number, asunto: string, mensaje: string) {
    try {
        const asuntoLimpio = validarTexto(asunto, "Escribe el asunto del correo.", MAX_CARACTERES_ASUNTO_REVISION, "El asunto");
        const mensajeLimpio = validarMotivo(mensaje, "Debes escribir un mensaje de corrección.");

        await conEmpresaAdmin(empresaId, "admin.empresas.revisar", async (tx, admin, empresa) => {
            if (!accionesAdminEmpresa(empresa).pedirCorreccion) {
                throw new ErrorProcesoSeleccion("Solo puedes pedir correcciones a un expediente enviado a revisión.");
            }
            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: "REQUIERE_CAMBIOS",
                motivo_rechazo: mensajeLimpio, // Para mostrarlo rápido en la UI de empresa o en correos
            });

            await tx.documentoVerificacionEmpresa.updateMany({
                where: { empresaId, resultado: "PENDIENTE" },
                data: CSF_SIN_REVISAR_BORRADA,
            });

            await registrarCambioDeEstado(tx, admin, empresa, {
                accion: ACCION_EMPRESA_CORRECCIONES_PEDIDAS, estatus: "REQUIERE_CAMBIOS", motivo: mensajeLimpio,
            });
            await tx.historialComunicacion.create({
                data: {
                    empresaId, adminId: admin.id, adminNombre: admin.nombre,
                    asunto: asuntoLimpio, mensaje: mensajeLimpio, tipo: "CORRECCION_DATOS",
                },
            });
            await encolarNotificacionEmpresa(tx, empresa, {
                asunto: `Acción Requerida: ${asuntoLimpio}`,
                titulo: "Se requieren correcciones en tu perfil",
                mensaje: `El administrador ha revisado tu perfil y solicita realizar los siguientes cambios para poder aprobar tu cuenta:\n\n"${mensajeLimpio}"\n\nPor favor, ingresa a tu panel para realizar las correcciones solicitadas.`,
                tipoColor: "WARNING",
            });
        });

        revalidarPanelAdmin(empresaId);
        revalidatePath("/empresa/inicio");
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al solicitar corrección") };
    }
}

/**
 * «Solicitar nuevos cambios» a una aprobada: sus vacantes abiertas se pausan (RN-EMP-08). La CSF validada se conserva
 * salvo que el admin pida otra (PM, 2026-11-19; DEC-021); si la empresa cambia RFC o razón social, se le pide de
 * todos modos.
 */
export async function enviarCambioDesdeAprobada(empresaId: number, mensaje: string, pedirCsfNueva = false) {
    try {
        const mensajeLimpio = validarMotivo(mensaje, "El motivo es obligatorio para regresar a revisión.");
        if (typeof pedirCsfNueva !== "boolean") return { error: "Indica si se pide una constancia nueva." };

        await conEmpresaAdmin(empresaId, "admin.empresas.revisar", async (tx, admin, empresa) => {
            if (!accionesAdminEmpresa(empresa).pedirCambiosAprobada) {
                throw new ErrorProcesoSeleccion("Solo se pueden solicitar nuevos cambios a una empresa aprobada.");
            }

            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: "REQUIERE_CAMBIOS",
                motivo_rechazo: mensajeLimpio,
            });

            if (pedirCsfNueva) {
                await tx.documentoVerificacionEmpresa.updateMany({ where: { empresaId }, data: CSF_REINICIADA });
            }

            // RN-EMP-08 (DEC-019): al reaprobarla siguen pausadas; la empresa las reabre
            await pausarVacantesAbiertas(tx, empresaId);

            await registrarCambioDeEstado(tx, admin, empresa, {
                accion: ACCION_EMPRESA_CORRECCIONES_PEDIDAS, estatus: "REQUIERE_CAMBIOS", motivo: mensajeLimpio,
                extra: { csfNueva: pedirCsfNueva },
            });
            await registrarYAvisar(tx, empresa, admin, mensajeLimpio, avisoCambiosAprobada(mensajeLimpio, pedirCsfNueva));
        });

        revalidarEfectosDelEstado(empresaId);
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al solicitar nuevos cambios.") };
    }
}

/**
 * RN-ADM-03 (DEC-047, DEC-063): desde APROBADA, o desde REQUIERE_CAMBIOS si ya había sido aprobada. Se guardan el
 * estado de origen y la fecha (RN-EMP-09: a los 30 días la tarea diaria cierra sus postulaciones en proceso). Sus
 * vacantes abiertas se pausan. Una CSF validada se conserva (DEC-022); una subida sin revisar se borra (PM, 2026-11-19).
 */
export async function suspenderEmpresa(empresaId: number, motivo: string) {
    try {
        const motivoLimpio = validarMotivo(motivo, "El motivo de suspensión es obligatorio.");

        await conEmpresaAdmin(empresaId, "admin.empresas.suspender", async (tx, admin, empresa) => {
            if (!accionesAdminEmpresa(empresa).suspender) {
                throw new ErrorProcesoSeleccion(empresa.estatus_verificacion === "REQUIERE_CAMBIOS"
                    ? "Solo se puede suspender una empresa en correcciones si ya había sido aprobada."
                    : "Solo se pueden suspender empresas aprobadas o en correcciones.");
            }
            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: "SUSPENDIDA",
                motivo_rechazo: motivoLimpio,
                estatusAntesDeSuspension: empresa.estatus_verificacion,
                // RN-EMP-09 (DEC-026): cada suspensión cuenta sus propios 30 días
                suspendidaAt: new Date(),
            });

            await tx.documentoVerificacionEmpresa.updateMany({
                where: { empresaId, resultado: "PENDIENTE" },
                data: CSF_SIN_REVISAR_BORRADA,
            });

            await pausarVacantesAbiertas(tx, empresaId);

            await registrarCambioDeEstado(tx, admin, empresa, { accion: ACCION_EMPRESA_SUSPENDIDA, estatus: "SUSPENDIDA", motivo: motivoLimpio });
            await registrarYAvisar(tx, empresa, admin, motivoLimpio, avisoSuspension(motivoLimpio));
        });

        revalidarEfectosDelEstado(empresaId);
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al suspender empresa") };
    }
}

/**
 * RN-EMP-10 (DEC-022, DEC-063): una suspendida vuelve al estado desde el que se la suspendió, sin pedir otra CSF;
 * una rechazada pasa a correcciones y debe subir una CSF nueva. Ninguna queda en revisión ni reabre vacantes.
 */
export async function reactivarEmpresa(empresaId: number, motivo: string) {
    try {
        const motivoLimpio = validarMotivo(motivo, "El motivo de reactivación es obligatorio.");

        await conEmpresaAdmin(empresaId, "admin.empresas.reactivar", async (tx, admin, empresa) => {
            const destino = accionesAdminEmpresa(empresa).reactivarHacia;
            if (!destino || (destino !== "APROBADA" && destino !== "REQUIERE_CAMBIOS")) {
                throw new ErrorProcesoSeleccion("Solo se pueden reactivar empresas rechazadas o suspendidas.");
            }
            const desde = empresa.estatus_verificacion === "RECHAZADA" ? "RECHAZADA" : "SUSPENDIDA";

            await actualizarEmpresa(tx, empresa, {
                estatus_verificacion: destino,
                motivo_rechazo: destino === "REQUIERE_CAMBIOS" ? motivoLimpio : null,
                estatusAntesDeSuspension: null,
                suspendidaAt: null,
            });

            if (desde === "RECHAZADA") {
                await tx.documentoVerificacionEmpresa.updateMany({ where: { empresaId }, data: CSF_REINICIADA });
            }

            await registrarCambioDeEstado(tx, admin, empresa, { accion: ACCION_EMPRESA_REACTIVADA, estatus: destino, motivo: motivoLimpio });
            await registrarYAvisar(tx, empresa, admin, motivoLimpio, avisoReactivacion(desde, destino, motivoLimpio));
        });

        revalidarEfectosDelEstado(empresaId);
        return { success: true };
    } catch (error: unknown) {
        return { error: mensajeError(error, "Error al reactivar empresa") };
    }
}
