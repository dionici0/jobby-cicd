"use server"

import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { revalidatePath } from "next/cache";
import { esVisibleParaEstudiantes, ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { CONFIRMACION_SELECCION, MENSAJES_PREDETERMINADOS, confirmacionDecision, tituloDecision } from "@/lib/postulaciones/textosDecision";
import { condicionesCambiadas, MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR } from "@/lib/vacanteCondiciones";
import { faltantesParaPostular, mensajeFaltaParaPostular } from "@/lib/perfilEstudiante";
import { AVISO_CONFIRMAR_TRAMITES_ESTADIA, CAMPO_ACEPTA_TRAMITES_ESTADIA, esVacanteEstadiaProfesional } from "@/lib/avisoEstadia";
import { construirSnapshotPerfil, construirSnapshotVacante } from "@/lib/postulaciones/snapshot";
import { AutorMensaje, EstatusPostulacion, RolUsuario } from "@prisma/client";
import { borrarCVSiNadieLoUsa, guardarArchivoCV } from "@/lib/cv/archivoCV";
import { encodeId } from "@/lib/utils/hash";
import { seleccionarCandidatoService } from "@/lib/postulaciones/seleccionarCandidato";
import { transicionesPostulacionPermitidas } from "@/lib/transicionesPostulacion";
import { limpiarIntencionPostular } from "@/lib/intentPostulacion";
import { AVISO_CANCELADA_CON_LA_CUENTA, canceladaConLaCuenta, validarMensajePostulacion } from "@/lib/reglasPostulacion";
import { bloquearCuentaActor, bloquearPostulacion, bloquearVacante, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { z } from "zod";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { motivoSinPermiso, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";
import { MAX_BYTES_ARCHIVO, ARCHIVO_MUY_GRANDE } from "@/lib/limitesSubida";

const CINCO_MINUTOS_MS = 5 * 60 * 1000;
const identificadorSchema = z.number().int().positive();
const versionSchema = z.number().int().positive().optional();
type ResultadoPostulacion =
    | { success: true; message: string; error?: never }
    | { error: string; success?: false; message?: never };

/**
 * 1. Postularse o editar postulación existente dentro del periodo de gracia de 5 minutos.
 */
export async function postularVacanteAction(formData: FormData) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.ESTUDIANTE],
            exigirVerificado: true,
        });

        if (!usuario || !usuario.estudiante) {
            return { error: "Debes iniciar sesión con una cuenta de estudiante activa y verificada para postularte." };
        }

        const estudiante = usuario.estudiante;

        // RN-POS-02 (DEC-039): el perfil actual tiene lo básico; foto y experiencia no se piden
        const faltantes = faltantesParaPostular(estudiante);
        if (faltantes.length > 0) return { error: mensajeFaltaParaPostular(faltantes) };

        const entrada = z.object({ vacanteId: z.coerce.number().int().positive(), opcionCV: z.enum(["perfil", "nuevo"]) }).safeParse({ vacanteId: formData.get("vacanteId"), opcionCV: formData.get("opcionCV") });
        if (!entrada.success) {
            return { error: "Identificador de vacante inválido." };
        }
        const { vacanteId, opcionCV } = entrada.data;

        const vacante = await prisma.vacante.findUnique({
            where: { id: vacanteId },
            include: {
                empresa: {
                    include: {
                        usuario: { select: { id: true, correo: true, estadoCuenta: true } }
                    }
                }
            },
        });

        if (!vacante) {
            return { error: "La vacante no existe o ya no está disponible." };
        }

        if (vacante.procesoConcluidoAt !== null || !esVisibleParaEstudiantes(vacante)) {
            return {
                error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida).",
            };
        }

        // RN-POS-16 (HZ-85): en una estadía, la casilla de los trámites la revisa también el servidor,
        // al postular y al editar, desde la web y desde la app
        const aceptaTramitesEstadia = formData.get(CAMPO_ACEPTA_TRAMITES_ESTADIA) === "true";
        if (esVacanteEstadiaProfesional(vacante) && !aceptaTramitesEstadia) {
            return { error: AVISO_CONFIRMAR_TRAMITES_ESTADIA };
        }

        // Verificar postulación existente
        const postulacionExistente = await prisma.postulacion.findUnique({
            where: {
                estudianteId_vacanteId: { estudianteId: estudiante.id, vacanteId }
            }
        });

        const ahora = Date.now();

        if (postulacionExistente) {
            const editableHasta = new Date(postulacionExistente.editableHasta).getTime();
            const tiempoRestante = editableHasta - ahora;

            // RN-POS-03: lo que se canceló con la baja (o la desactivación) de la cuenta no se vuelve a enviar
            if (canceladaConLaCuenta(postulacionExistente)) return { error: AVISO_CANCELADA_CON_LA_CUENTA };

            // Si ya no está en gracia o ya fue procesada por la empresa
            if (postulacionExistente.estatus !== EstatusPostulacion.ENVIADA && postulacionExistente.estatus !== EstatusPostulacion.CANCELADA) {
                return { error: "La empresa ya está revisando tu postulación y no es posible editarla." };
            }

            if (tiempoRestante <= 0) {
                return { error: "El período de gracia de 5 minutos para modificar esta postulación ha expirado." };
            }
        }

        // RN-POS-05 (DEC-042): el CV con que se envía queda como referencia a `ArchivoCV`. El del perfil se
        // reutiliza; uno subido solo para esta postulación se guarda una vez, dentro de la transacción.
        let cvNuevo: Buffer | null = null;

        if (opcionCV === "perfil") {
            if (!estudiante.cvArchivoId) {
                return { error: "No tienes un CV registrado en tu perfil. Por favor sube uno nuevo." };
            }
        } else {
            const nuevoCV = formData.get("nuevo_cv");
            if (!nuevoCV || typeof nuevoCV === "string" || nuevoCV.size === 0) {
                return { error: "Debes seleccionar un archivo PDF para tu currículum." };
            }

            // Validaciones de seguridad para el archivo
            // HZ-113: 4 MB, por el tope de 4.5 MB de Vercel por petición
            if (nuevoCV.size > MAX_BYTES_ARCHIVO) {
                return { error: ARCHIVO_MUY_GRANDE };
            }

            const buffer = Buffer.from(await nuevoCV.arrayBuffer());
            // Validar cabecera mágica de PDF (%PDF-)
            if (buffer.length < 4 || buffer.toString("ascii", 0, 4) !== "%PDF") {
                return { error: "El archivo proporcionado no es un PDF válido." };
            }

            cvNuevo = buffer;
        }

        const fueEdicion = await ejecutarTransaccionSeleccion(async (tx) => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.ESTUDIANTE });
            if (!actor.estudiante) throw new ErrorProcesoSeleccion("No autorizado.");
            // RN-POS-05: el estudiante, justo después de su cuenta. Sus postulaciones y los cambios de su CV se
            // esperan entre sí, así ninguna borra el archivo que otra está por referenciar (revisión de KAN-42)
            await tx.$queryRaw`SELECT id FROM "Estudiante" WHERE id = ${actor.estudiante.id} FOR UPDATE`;
            const vacante = await bloquearVacante(tx, vacanteId);
            if (!vacante || vacante.procesoConcluidoAt !== null || !esVisibleParaEstudiantes(vacante)) {
                throw new ErrorProcesoSeleccion("Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida).");
            }
            // RN-POS-16: otra vez con la vacante bloqueada, por si la empresa la cambió a estadía
            if (esVacanteEstadiaProfesional(vacante) && !aceptaTramitesEstadia) throw new ErrorProcesoSeleccion(AVISO_CONFIRMAR_TRAMITES_ESTADIA);
            const estudiante = await tx.estudiante.findUnique({
                where: { id: actor.estudiante.id },
                include: { universidad: true, carrera: true, experiencias: true, experienciasAcreditadas: { where: { postulacionId: null } }, proyectos: true, educacion_extra: true },
            });
            if (!estudiante) throw new ErrorProcesoSeleccion("No autorizado.");
            // RN-POS-02: otra vez, con la cuenta bloqueada, por si borró su CV mientras tanto
            const faltantesAhora = faltantesParaPostular(estudiante);
            if (faltantesAhora.length > 0) throw new ErrorProcesoSeleccion(mensajeFaltaParaPostular(faltantesAhora));
            if (opcionCV === "perfil" && !estudiante.cvArchivoId) throw new ErrorProcesoSeleccion("No tienes un CV registrado en tu perfil. Por favor sube uno nuevo.");
            const existente = await tx.postulacion.findUnique({
                where: { estudianteId_vacanteId: { estudianteId: estudiante.id, vacanteId } },
            });
            if (existente) await tx.$queryRaw`SELECT id FROM "Postulacion" WHERE id = ${existente.id} FOR UPDATE`;
            const postulacion = existente ? await tx.postulacion.findUnique({ where: { id: existente.id } }) : null;
            const ahora = new Date();
            if (postulacion && canceladaConLaCuenta(postulacion)) throw new ErrorProcesoSeleccion(AVISO_CANCELADA_CON_LA_CUENTA);
            if (postulacion && postulacion.estatus !== EstatusPostulacion.ENVIADA && postulacion.estatus !== EstatusPostulacion.CANCELADA) {
                throw new ErrorProcesoSeleccion("La empresa ya está revisando tu postulación y no es posible editarla.");
            }
            if (postulacion && postulacion.editableHasta <= ahora) throw new ErrorProcesoSeleccion("El período de gracia de 5 minutos para modificar esta postulación ha expirado.");
            if (postulacionExistente ? (!postulacion || postulacion.version !== postulacionExistente.version) : postulacion !== null) {
                throw new ErrorProcesoSeleccion("La postulación cambió mientras la editabas. Recarga la página.");
            }
            const editableHasta = postulacion?.editableHasta ?? new Date(ahora.getTime() + CINCO_MINUTOS_MS);
            const cvArchivoId = cvNuevo ? await guardarArchivoCV(tx, estudiante.id, cvNuevo) : estudiante.cvArchivoId;
            const snapshots = {
                cvArchivoId,
                perfil_snapshot: construirSnapshotPerfil(estudiante),
                vacante_snapshot: construirSnapshotVacante(vacante),
            };
            let post;
            if (postulacion) {
                const actualizacion = await tx.postulacion.updateMany({
                    where: { id: postulacion.id, estudianteId: estudiante.id, vacanteId, version: postulacion.version, estatus: postulacion.estatus, editableHasta: { gt: ahora } },
                    data: { ...snapshots, estatus: EstatusPostulacion.ENVIADA, version: { increment: 1 }, canceladaAt: null },
                });
                if (actualizacion.count !== 1) throw new ErrorProcesoSeleccion("La postulación cambió mientras la editabas. Recarga la página.");
                post = { id: postulacion.id, version: postulacion.version + 1 };
                // Opción A del PM: el CV que la edición deja sin uso se borra
                if (postulacion.cvArchivoId !== cvArchivoId) await borrarCVSiNadieLoUsa(tx, postulacion.cvArchivoId);
            } else {
                post = await tx.postulacion.create({ data: {
                    estudianteId: actor.estudiante.id,
                    vacanteId,
                    estatus: EstatusPostulacion.ENVIADA,
                    editableHasta,
                    version: 1,
                    ...snapshots,
                } });
            }

            // Registrar evento de auditoría
            await tx.postulacionEvento.create({
                data: {
                    postulacionId: post.id,
                    secuencia: post.version,
                    tipo: postulacion ? "EDITADA" : "CREADA",
                    actorRol: RolUsuario.ESTUDIANTE,
                    actorId: usuario.id,
                    estatusAnterior: postulacion?.estatus ?? null,
                    estatusNuevo: EstatusPostulacion.ENVIADA,
                    mensajePublico: postulacion
                        ? "Postulación actualizada por el estudiante durante el período de gracia."
                        : "Postulación enviada por el estudiante.",
                    autorMensaje: AutorMensaje.ESTUDIANTE,
                }
            });

            // RN-NOT-02, RN-NOT-03 (KAN-43, DEC-053, DEC-068): ni aviso ni correo por cada postulación. La campana de la
            // empresa la cuenta al terminar la gracia y la tarea diaria le manda el resumen
            return postulacion !== null;
        });

        revalidatePath("/inicio");
        revalidatePath("/mis-postulaciones");
        revalidatePath(`/empresa/candidatos/${encodeId(vacanteId)}`);

        await limpiarIntencionPostular();

        return {
            success: true,
            message: fueEdicion
                ? "¡Postulación actualizada correctamente! Puedes seguir modificándola dentro del plazo de gracia."
                : "¡Postulación enviada con éxito! Tienes 5 minutos de gracia para hacer ajustes o cancelarla.",
        };

    } catch (error: unknown) {
        console.error("Error postular:", error);
        return { error: error instanceof ErrorProcesoSeleccion ? error.message : "Error al procesar la postulación." };
    }
}


/**
 * 2. Cancelar postulación de forma lógica (Regla H01 y D04).
 */
export async function cancelarPostulacionAction(postulacionId: number): Promise<ResultadoPostulacion> {
    try {
        if (!identificadorSchema.safeParse(postulacionId).success) return { error: "Identificador de postulación inválido." };
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.ESTUDIANTE],
        });

        if (!usuario?.estudiante) {
            return { error: "No autorizado: Debes ser el estudiante titular de la postulación." };
        }

        const resultado = await ejecutarTransaccionSeleccion(async (tx): Promise<{ vacanteId: number } | { error: string }> => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.ESTUDIANTE });
            const vacante = await bloquearPostulacion(tx, postulacionId);
            const postulacion = vacante && await tx.postulacion.findUnique({
                where: { id: postulacionId },
                include: { vacante: true }
            });

            if (!postulacion) return { error: "Postulación no encontrada." };

            // Regla H01: Verificación estricta de propiedad
            if (!actor.estudiante || !vacante || postulacion.estudianteId !== actor.estudiante.id || postulacion.vacanteId !== vacante.id) {
                return { error: "Acceso denegado: Esta postulación pertenece a otro estudiante." };
            }

            // Regla D01 / D05: Solo dentro de los 5 minutos de gracia
            const editableHasta = new Date(postulacion.editableHasta).getTime();
            const ahora = Date.now();

            if (postulacion.estatus !== EstatusPostulacion.ENVIADA) {
                return { error: "No se puede cancelar: La postulación ya no está en estado editable." };
            }

            if (ahora >= editableHasta) {
                return { error: "Bloqueado: El tiempo de gracia de 5 minutos ha expirado." };
            }

            // Cancelación lógica transaccional
            const updated = await tx.postulacion.updateMany({
                where: { id: postulacionId, estudianteId: actor.estudiante.id, vacanteId: vacante.id, version: postulacion.version, estatus: EstatusPostulacion.ENVIADA, editableHasta: { gt: new Date(ahora) } },
                data: {
                    estatus: EstatusPostulacion.CANCELADA,
                    canceladaAt: new Date(),
                    version: { increment: 1 },
                }
            });
            if (updated.count !== 1) throw new ErrorProcesoSeleccion("La postulación cambió. Recarga la página.");

            await tx.postulacionEvento.create({
                data: {
                    postulacionId,
                    secuencia: postulacion.version + 1,
                    tipo: "CANCELADA",
                    actorRol: RolUsuario.ESTUDIANTE,
                    actorId: usuario.id,
                    estatusAnterior: EstatusPostulacion.ENVIADA,
                    estatusNuevo: EstatusPostulacion.CANCELADA,
                    mensajePublico: "Postulación cancelada por el estudiante durante el período de gracia.",
                    autorMensaje: AutorMensaje.ESTUDIANTE,
                }
            });
            return { vacanteId: postulacion.vacanteId };
        });
        if ("error" in resultado) return { error: resultado.error };

        revalidatePath("/mis-postulaciones");
        revalidatePath(`/empresa/candidatos/${encodeId(resultado.vacanteId)}`);
        return { success: true, message: "Postulación cancelada correctamente." };

    } catch (error: unknown) {
        console.error("Error cancelar postulación:", error);
        return { error: error instanceof ErrorProcesoSeleccion ? error.message : "Error al cancelar la postulación." };
    }
}

/**
 * 3. Reactivar una postulación cancelada dentro del mismo plazo original de 5 minutos (Regla D04).
 */
export async function reactivarPostulacionAction(postulacionId: number): Promise<ResultadoPostulacion> {
    try {
        if (!identificadorSchema.safeParse(postulacionId).success) return { error: "Identificador de postulación inválido." };
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.ESTUDIANTE],
        });

        if (!usuario?.estudiante) {
            return { error: "No autorizado." };
        }

        const resultado = await ejecutarTransaccionSeleccion(async (tx): Promise<{ success: true } | { error: string }> => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.ESTUDIANTE });
            const vacante = await bloquearPostulacion(tx, postulacionId);
            const postulacion = vacante && await tx.postulacion.findUnique({
                where: { id: postulacionId },
                include: { vacante: true }
            });

            if (!postulacion) return { error: "Postulación no encontrada." };

            if (!actor.estudiante || !vacante || postulacion.estudianteId !== actor.estudiante.id || postulacion.vacanteId !== vacante.id) {
                return { error: "No autorizado para reactivar esta postulación." };
            }

            if (postulacion.estatus !== EstatusPostulacion.CANCELADA) {
                return { error: "La postulación no está cancelada." };
            }

            // RN-POS-03: lo que se canceló con la baja (o la desactivación) de la cuenta sigue cancelado
            if (canceladaConLaCuenta(postulacion)) return { error: AVISO_CANCELADA_CON_LA_CUENTA };

            const editableHasta = new Date(postulacion.editableHasta).getTime();
            const ahora = Date.now();

            if (ahora >= editableHasta) {
                return { error: "El tiempo de gracia original de 5 minutos ha expirado. Ya no es posible reactivarla." };
            }

            if (vacante.procesoConcluidoAt !== null || !esVisibleParaEstudiantes(vacante)) {
                return { error: "La convocatoria ya no acepta postulaciones." };
            }

            // RN-VAC-09: lo que reactiva debe coincidir con las condiciones a las que se postuló
            if (condicionesCambiadas(postulacion.vacante_snapshot, vacante).length > 0) {
                return { error: MENSAJE_CONDICIONES_CAMBIARON_AL_REACTIVAR };
            }

            const updated = await tx.postulacion.updateMany({
                where: { id: postulacionId, estudianteId: actor.estudiante.id, vacanteId: vacante.id, version: postulacion.version, estatus: EstatusPostulacion.CANCELADA, editableHasta: { gt: new Date(ahora) } },
                data: {
                    estatus: EstatusPostulacion.ENVIADA,
                    canceladaAt: null,
                    version: { increment: 1 },
                }
            });
            if (updated.count !== 1) throw new ErrorProcesoSeleccion("La postulación cambió. Recarga la página.");

            await tx.postulacionEvento.create({
                data: {
                    postulacionId,
                    secuencia: postulacion.version + 1,
                    tipo: "REACTIVADA",
                    actorRol: RolUsuario.ESTUDIANTE,
                    actorId: usuario.id,
                    estatusAnterior: EstatusPostulacion.CANCELADA,
                    estatusNuevo: EstatusPostulacion.ENVIADA,
                    mensajePublico: "Postulación reactivada por el estudiante.",
                    autorMensaje: AutorMensaje.ESTUDIANTE,
                }
            });
            return { success: true };
        });
        if ("error" in resultado) return { error: resultado.error };

        revalidatePath("/mis-postulaciones");
        return { success: true, message: "Postulación reactivada con éxito." };

    } catch (error: unknown) {
        return { error: error instanceof ErrorProcesoSeleccion ? error.message : "Error al reactivar la postulación." };
    }
}

/**
 * 4. Empresa registra primera lectura del expediente (Transición ENVIADA -> VISTA).
 */
export async function marcarPostulacionVistaAction(
    postulacionId: number,
    versionEsperada?: number,
): Promise<
    | { success: true; estatusActual: EstatusPostulacion; versionActual: number }
    | { success: false; error: string }
> {
    try {
        if (!identificadorSchema.safeParse(postulacionId).success || !versionSchema.safeParse(versionEsperada).success) return { success: false, error: "Identificador o versión de postulación inválidos." };
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA],
        });

        if (!usuario?.empresa) return { success: false, error: "No autorizado" };
        const empresa = usuario.empresa;
        // RN-EMP-07 (PM, 2026-11-19): la aprobada y la que está en correcciones tras haber sido aprobada; en revisión
        // o suspendida, abrir el expediente no cambia nada
        if (!permisosEmpresa(empresa).avanzarCandidatos) {
            return { success: false, error: motivoSinPermiso(empresa, "avanzar") };
        }

        const resultado = await ejecutarTransaccionSeleccion(async (tx): Promise<
            | { success: true; estatusActual: EstatusPostulacion; versionActual: number; vacanteId: number }
            | { success: false; error: string }
        > => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.EMPRESA });
            const vacante = await bloquearPostulacion(tx, postulacionId);
            if (!vacante || vacante.empresaId !== actor.empresa?.id) {
                return { success: false, error: "Postulación no encontrada o no pertenece a tu empresa" };
            }
            // La empresa ya está bloqueada: su estado no cambia mientras dura la transacción
            if (!permisosEmpresa(vacante.empresa).avanzarCandidatos) {
                return { success: false, error: motivoSinPermiso(vacante.empresa, "avanzar") };
            }
            const postulacion = await tx.postulacion.findUnique({ where: { id: postulacionId, vacanteId: vacante.id } });
            if (!postulacion) return { success: false, error: "Postulación no encontrada o no pertenece a tu empresa" };

            // Si ya pasó el periodo de gracia y el estatus es ENVIADA, marcar como VISTA
            const ahora = Date.now();
            const editableHasta = new Date(postulacion.editableHasta).getTime();

            if (ahora < editableHasta || postulacion.estatus === EstatusPostulacion.CANCELADA) {
                return { success: false, error: "La postulación aún está en período de gracia o fue cancelada." };
            }

            if (postulacion.estatus !== EstatusPostulacion.ENVIADA) {
                return { success: true, estatusActual: postulacion.estatus, versionActual: postulacion.version, vacanteId: vacante.id };
            }
            if (versionEsperada !== undefined && postulacion.version !== versionEsperada) {
                return { success: false, error: "El expediente cambió mientras lo abrías. Reintenta la apertura." };
            }

            const primeraVistaAt = postulacion.primeraVistaAt ?? new Date();
            const actualizacion = await tx.postulacion.updateMany({
                where: { id: postulacionId, vacanteId: vacante.id, estatus: EstatusPostulacion.ENVIADA, version: postulacion.version, editableHasta: { lte: new Date(ahora) } },
                data: {
                    estatus: EstatusPostulacion.VISTA,
                    primeraVistaAt,
                    version: { increment: 1 },
                },
            });

            if (actualizacion.count !== 1) {
                throw new ErrorProcesoSeleccion("El expediente cambió mientras lo abrías. Reintenta la apertura.");
            }

            const versionActual = postulacion.version + 1;
            await tx.postulacionEvento.create({
                data: {
                    postulacionId,
                    secuencia: versionActual,
                    tipo: "VISTA",
                    actorRol: RolUsuario.EMPRESA,
                    actorId: usuario.id,
                    estatusAnterior: EstatusPostulacion.ENVIADA,
                    estatusNuevo: EstatusPostulacion.VISTA,
                    mensajePublico: "La empresa ha visualizado el expediente del candidato.",
                    autorMensaje: AutorMensaje.JOBY,
                }
            });
            return { success: true, estatusActual: EstatusPostulacion.VISTA, versionActual, vacanteId: vacante.id };
        });
        if (!resultado.success) return resultado;
        revalidatePath(`/empresa/candidatos/${encodeId(resultado.vacanteId)}`);
        revalidatePath("/mis-postulaciones");

        return { success: true, estatusActual: resultado.estatusActual, versionActual: resultado.versionActual };
    } catch (error) {
        return { success: false, error: error instanceof ErrorProcesoSeleccion ? error.message : "Error al marcar como vista." };
    }
}

/**
 * 5. Empresa actualiza el estatus de la candidatura (EN_REVISION, ACEPTADA, RECHAZADA)
 */
export async function cambiarEstatusPostulacionAction({
    postulacionId,
    nuevoEstatus,
    mensajePublico,
    notaInterna,
    versionEsperada,
}: {
    postulacionId: number;
    nuevoEstatus: EstatusPostulacion;
    mensajePublico?: string;
    notaInterna?: string;
    versionEsperada?: number;
}): Promise<ResultadoPostulacion> {
    try {
        if (!identificadorSchema.safeParse(postulacionId).success || !versionSchema.safeParse(versionEsperada).success || !z.enum(EstatusPostulacion).safeParse(nuevoEstatus).success) return { error: "Identificador, estatus o versión de postulación inválidos." };
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA],
        });

        if (!usuario?.empresa) return { error: "Acceso denegado: Solo empresas aprobadas pueden calificar candidatos." };
        const empresa = usuario.empresa;
        // RN-POS-06 (DEC-019, DEC-029): seleccionar exige empresa aprobada; «En revisión» y rechazar, también la que
        // está en correcciones tras haber sido aprobada
        const accion = nuevoEstatus === EstatusPostulacion.ACEPTADA ? "seleccionar" : "avanzar";
        const permisos = permisosEmpresa(empresa);
        if (!(accion === "seleccionar" ? permisos.seleccionar : permisos.avanzarCandidatos)) {
            return { error: motivoSinPermiso(empresa, accion) };
        }

        // RN-POS-11 (DEC-030, DEC-040): obligatorio al seleccionar; en «En revisión» y al rechazar es opcional y,
        // si la empresa no escribe, Joby envía el texto predeterminado
        const escrito = typeof mensajePublico === "string" ? mensajePublico.trim() : mensajePublico ?? "";
        const predeterminado = MENSAJES_PREDETERMINADOS[nuevoEstatus];
        const usaPredeterminado = escrito === "" && !!predeterminado;
        const validacionMensaje = usaPredeterminado && predeterminado
            ? { ok: true as const, limpio: predeterminado }
            : validarMensajePostulacion(escrito);
        // Si no es texto, validarMensajePostulacion responde «Mensaje inválido.»
        if (!validacionMensaje.ok) {
            return { error: validacionMensaje.mensaje };
        }
        const notaInternaVal = notaInterna?.trim();
        if (notaInternaVal && notaInternaVal.length > 1000) {
            return { error: "La nota interna supera el límite de 1000 caracteres." };
        }

        if (nuevoEstatus === EstatusPostulacion.ACEPTADA) {
            const resSeleccion = await seleccionarCandidatoService({ postulacionId, mensajePublico: validacionMensaje.limpio, notaInterna: notaInternaVal, versionEsperada });
            if (!resSeleccion.success) return { error: resSeleccion.error || "No fue posible seleccionar al candidato." };
            const ruta = await prisma.postulacion.findFirst({ where: { id: postulacionId, vacante: { empresaId: empresa.id } }, select: { vacanteId: true } });
            if (ruta) revalidatePath(`/empresa/candidatos/${encodeId(ruta.vacanteId)}`);
            revalidatePath(`/perfil-estudiante-snapshot/${encodeId(postulacionId)}`);
            revalidatePath("/mis-postulaciones");
            return { success: true, message: resSeleccion.message || CONFIRMACION_SELECCION };
        }

        const resultado = await ejecutarTransaccionSeleccion(async (tx): Promise<{ vacanteId: number } | { error: string }> => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.EMPRESA });
            const vacante = await bloquearPostulacion(tx, postulacionId);
            if (!vacante || vacante.empresaId !== actor.empresa?.id) {
                return { error: "Candidatura no encontrada o no pertenece a tu empresa." };
            }
            if (!permisosEmpresa(vacante.empresa).avanzarCandidatos) {
                return { error: motivoSinPermiso(vacante.empresa, "avanzar") };
            }
            if (vacante.procesoConcluidoAt !== null) {
                return { error: "El proceso de selección ya concluyó. Solo puedes consultar el expediente." };
            }
            const empresa = vacante.empresa;
            const postulacion = await tx.postulacion.findUnique({
                where: { id: postulacionId },
                include: {
                    vacante: true,
                    estudiante: {
                        include: {
                            usuario: { select: { id: true, correo: true } }
                        }
                    }
                }
            });

            if (!postulacion || postulacion.vacanteId !== vacante.id) {
                return { error: "Candidatura no encontrada o no pertenece a tu empresa." };
            }
            // RN-CTA-19: la cuenta del estudiante se borró; su postulación queda solo como historial
            if (!postulacion.estudiante) return { error: AVISO_CUENTA_NO_DISPONIBLE };

            // Regla D01: Debe haber terminado la gracia
            if (Date.now() < new Date(postulacion.editableHasta).getTime() || postulacion.estatus === EstatusPostulacion.CANCELADA) {
                return { error: "Esta candidatura aún no está disponible para evaluación." };
            }

            // Regla D09: ACEPTADA y RECHAZADA son finales en V1
            if (postulacion.estatus === EstatusPostulacion.ACEPTADA || postulacion.estatus === EstatusPostulacion.RECHAZADA) {
                return { error: "Esta candidatura ya tiene una resolución definitiva en V1 y no puede ser modificada." };
            }

            // Validar transiciones de estado permitidas (mapa compartido con la interfaz)
            const permitidas = transicionesPostulacionPermitidas(postulacion.estatus);
            if (!permitidas.includes(nuevoEstatus)) {
                return { error: `No se puede pasar de «${ETIQUETA_ESTATUS_POSTULACION[postulacion.estatus]}» a «${ETIQUETA_ESTATUS_POSTULACION[nuevoEstatus]}».` };
            }

            // Control de concurrencia optimista
            if (versionEsperada !== undefined && postulacion.version !== versionEsperada) {
                return { error: "La información de la candidatura fue actualizada por otro usuario. Por favor recarga la página." };
            }

            const ahora = new Date();
            const esResolucionFinal = nuevoEstatus === EstatusPostulacion.RECHAZADA;

            const updated = await tx.postulacion.updateMany({
                where: { id: postulacionId, vacanteId: vacante.id, version: postulacion.version,
                    estatus: postulacion.estatus, editableHasta: { lte: ahora },
                    vacante: { empresaId: vacante.empresaId, procesoConcluidoAt: null } },
                data: {
                    estatus: nuevoEstatus,
                    resueltaAt: esResolucionFinal ? ahora : postulacion.resueltaAt,
                    primeraVistaAt: postulacion.primeraVistaAt || ahora,
                    version: { increment: 1 },
                }
            });
            if (updated.count !== 1) throw new ErrorProcesoSeleccion("La información de la candidatura fue actualizada por otro usuario. Por favor recarga la página.");

            // 1. Guardar evento de auditoría
            await tx.postulacionEvento.create({
                data: {
                    postulacionId,
                    secuencia: postulacion.version + 1,
                    tipo: nuevoEstatus,
                    actorRol: RolUsuario.EMPRESA,
                    actorId: usuario.id,
                    estatusAnterior: postulacion.estatus,
                    estatusNuevo: nuevoEstatus,
                    mensajePublico: validacionMensaje.limpio,
                    // HZ-67: el texto predeterminado lo escribe Joby, no la empresa (PM, 2026-11-12)
                    autorMensaje: usaPredeterminado ? AutorMensaje.JOBY : AutorMensaje.EMPRESA,
                    notaInterna: notaInternaVal ?? null,
                }
            });

            // «Vista» no es una decisión: como abrir el expediente, solo cambia el estado, sin aviso (RN-NOT-04, DEC-054;
            // revisión de KAN-43). La pantalla de decidir no la ofrece.
            if (nuevoEstatus === EstatusPostulacion.VISTA) return { vacanteId: vacante.id };

            // 2. Aviso en la campana del estudiante, con el mensaje de la empresa o el predeterminado (HZ-54: sin
            // nombres internos de estados)
            const titulo = tituloDecision(nuevoEstatus);
            await tx.notificacion.create({
                data: {
                    usuarioId: postulacion.estudiante.usuario.id,
                    titulo,
                    // De qué vacante es, también cuando va el texto predeterminado
                    mensaje: `«${postulacion.vacante.titulo}», ${empresa.nombre_comercial}: ${validacionMensaje.limpio}`,
                    enlace: "/mis-postulaciones",
                    tipo: "GENERAL",
                }
            });

            // Actualizar revisión monotónica de BandejaEstado para el estudiante
            await tx.$executeRaw`
                INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
                VALUES (${postulacion.estudiante.usuario.id}, 1, NOW())
                ON CONFLICT ("usuarioId")
                DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
            `;

            // 3. Correo al estudiante solo con «No seleccionada»: «En revisión» va solo a la campana (RN-NOT-03, DEC-053,
            // KAN-43)
            if (!esResolucionFinal) return { vacanteId: vacante.id };
            const dedupKey = `postulacion-estatus:${postulacionId}:${nuevoEstatus}:${postulacion.version + 1}`;
            await tx.outboxEvento.create({
                data: {
                    tipo: "CAMBIO_ESTATUS",
                    postulacionId,
                    destinatarioEmail: postulacion.estudiante.usuario.correo,
                    destinatarioNombre: `${postulacion.estudiante.nombre} ${postulacion.estudiante.apellidoPaterno}`,
                    asunto: `${titulo} - ${postulacion.vacante.titulo}`,
                    titulo,
                    mensaje: `${validacionMensaje.limpio}\n\nEmpresa: ${empresa.nombre_comercial}\nVacante: ${postulacion.vacante.titulo}`,
                    enlace: "/mis-postulaciones",
                    enlaceTexto: "Revisar en Joby",
                    tipoColor: "INFO",
                    claveDeduplicacion: dedupKey,
                    notBefore: ahora,
                    estado: "PENDIENTE",
                }
            });
            enviarCorreosAlMomento();
            return { vacanteId: vacante.id };
        });
        if ("error" in resultado) return { error: resultado.error };

        revalidatePath(`/empresa/candidatos/${encodeId(resultado.vacanteId)}`);
        revalidatePath(`/perfil-estudiante-snapshot/${encodeId(postulacionId)}`);
        revalidatePath("/mis-postulaciones");

        return { success: true, message: confirmacionDecision(nuevoEstatus) };

    } catch (error: unknown) {
        console.error("Error al cambiar estatus:", error);
        return { error: error instanceof ErrorProcesoSeleccion ? error.message : "Error al actualizar el estatus de la postulación." };
    }
}

/**
 * 6. Verifica si el estudiante ya se ha postulado a una vacante.
 */
export async function verificarPostulacionExistente(vacanteId: number) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.ESTUDIANTE],
            exigirVerificado: false,
        });

        if (!usuario?.estudiante) return false;

        const postulacion = await prisma.postulacion.findUnique({
            where: {
                estudianteId_vacanteId: {
                    estudianteId: usuario.estudiante.id,
                    vacanteId
                }
            }
        });

        return postulacion !== null && postulacion.estatus !== EstatusPostulacion.CANCELADA;
    } catch {
        return false;
    }
}

