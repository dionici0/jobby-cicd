import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { AutorMensaje, EstatusPostulacion, RolUsuario } from "@prisma/client";
import { bloquearCuentaActor, bloquearPostulacion, ejecutarTransaccionSeleccion, ErrorProcesoSeleccion } from "./transaccion";
import { AVISO_CUENTA_NO_DISPONIBLE } from "@/lib/cuentas/visibilidad";
import { validarMensajePostulacion } from "@/lib/reglasPostulacion";
import { AVISO_SELECCION, CONFIRMACION_SELECCION, TITULO_SELECCION } from "./textosDecision";
import { ETIQUETA_ESTATUS_POSTULACION } from "@/lib/vacanteEstatus";
import { motivoSinPermiso, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";

export interface SeleccionarCandidatoInput {
    postulacionId: number;
    mensajePublico?: string;
    notaInterna?: string;
    versionEsperada?: number;
}

export interface SeleccionarCandidatoResultado {
    success: boolean;
    error?: string;
    message?: string;
}

/**
 * Seleccionar a un candidato (RN-POS-08, RN-POS-09, RN-POS-13; DEC-024, DEC-030, DEC-037).
 * «Seleccionada» (ACEPTADA) es el final dentro de Joby: la empresa sigue el proceso fuera de la app con el
 * correo y el teléfono del estudiante (RN-POS-15). En una sola transacción, con el orden de bloqueos de siempre
 * (cuenta → Empresa → Vacante → Postulación):
 * 1. revisa la gracia, la transición, la versión y que la vacante no esté cerrada;
 * 2. pasa la postulación a ACEPTADA;
 * 3. escribe el evento con el mensaje de la empresa (obligatorio), la campana y el correo en la cola.
 * Sin plazas ni reservas: se puede seleccionar a varios candidatos mientras la vacante siga abierta. No crea
 * invitaciones de chat ni perfiles de comunidad, así que una falla de esas funciones no deshace la selección.
 */
export async function seleccionarCandidatoService(
    input: SeleccionarCandidatoInput
): Promise<SeleccionarCandidatoResultado> {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA],
        });

        if (!usuario?.empresa) {
            return { success: false, error: "No autorizado: Solo empresas aprobadas pueden seleccionar candidatos." };
        }
        // RN-POS-11: al seleccionar, el mensaje al estudiante es obligatorio
        const mensaje = validarMensajePostulacion(input.mensajePublico ?? "");
        if (!mensaje.ok) return { success: false, error: mensaje.mensaje };

        return await ejecutarTransaccionSeleccion(async (tx) => {
            const actor = await bloquearCuentaActor(tx, { usuarioId: usuario.id, rol: RolUsuario.EMPRESA });
            const vacanteFila = await bloquearPostulacion(tx, input.postulacionId);
            if (!vacanteFila) throw new ErrorProcesoSeleccion("Postulación no encontrada.");
            if (!actor.empresa || vacanteFila.empresaId !== actor.empresa.id) {
                throw new ErrorProcesoSeleccion("Acceso denegado: Esta postulación pertenece a otra empresa.");
            }
            // RN-POS-06 (DEC-019): «Seleccionada» es definitiva; solo una empresa aprobada, con la empresa ya bloqueada
            if (!permisosEmpresa(vacanteFila.empresa).seleccionar) {
                throw new ErrorProcesoSeleccion(motivoSinPermiso(vacanteFila.empresa, "seleccionar"));
            }
            const ahora = new Date();
            const postulacion = await tx.postulacion.findUnique({
                where: { id: input.postulacionId },
                select: {
                    id: true,
                    estatus: true,
                    version: true,
                    editableHasta: true,
                    primeraVistaAt: true,
                    vacanteId: true,
                    estudianteId: true,
                    estudiante: {
                        select: {
                            id: true,
                            nombre: true,
                            apellidoPaterno: true,
                            usuarioId: true,
                            usuario: { select: { id: true, correo: true } },
                        }
                    },
                    vacante: {
                        select: {
                            id: true,
                            empresaId: true,
                            titulo: true,
                            procesoConcluidoAt: true,
                            empresa: { select: { id: true, nombre_comercial: true } }
                        }
                    }
                }
            });

            if (!postulacion) {
                return { success: false, error: "Postulación no encontrada." };
            }
            // RN-CTA-19: la cuenta del estudiante se borró; su postulación queda solo como historial
            if (!postulacion.estudiante) {
                return { success: false, error: AVISO_CUENTA_NO_DISPONIBLE };
            }

            if (postulacion.vacanteId !== vacanteFila.id || postulacion.vacante.empresaId !== actor.empresa.id) {
                return { success: false, error: "Acceso denegado: Esta postulación pertenece a otra empresa." };
            }

            // Validar que la postulación no esté en ventana de gracia de 5 minutos
            if (postulacion.editableHasta && new Date(postulacion.editableHasta) > ahora) {
                return { success: false, error: "La postulación aún se encuentra en su período de gracia de 5 minutos." };
            }

            // Validar transiciones permitidas (debe estar en ENVIADA, VISTA o EN_REVISION)
            const permitidasParaAceptar: EstatusPostulacion[] = [
                EstatusPostulacion.ENVIADA,
                EstatusPostulacion.VISTA,
                EstatusPostulacion.EN_REVISION
            ];

            if (!permitidasParaAceptar.includes(postulacion.estatus)) {
                return {
                    success: false,
                    error: `No es posible seleccionar una candidatura «${ETIQUETA_ESTATUS_POSTULACION[postulacion.estatus]}».`
                };
            }

            // Control de concurrencia optimista sobre la postulación
            if (input.versionEsperada !== undefined && postulacion.version !== input.versionEsperada) {
                return {
                    success: false,
                    error: "La información de la candidatura fue modificada por otro usuario. Por favor recarga la página."
                };
            }

            if (vacanteFila.procesoConcluidoAt !== null) {
                return {
                    success: false,
                    error: "El proceso de selección para esta convocatoria ya ha concluido formalmente."
                };
            }

            // Pasa a ACEPTADA (CAS sobre la versión, el estatus y la vacante sin cerrar)
            const cambio = await tx.postulacion.updateMany({
                where: {
                    id: postulacion.id, version: input.versionEsperada ?? postulacion.version,
                    estatus: postulacion.estatus, vacanteId: vacanteFila.id,
                    vacante: { empresaId: actor.empresa.id, procesoConcluidoAt: null },
                    editableHasta: { lte: ahora },
                },
                data: {
                    estatus: EstatusPostulacion.ACEPTADA,
                    resueltaAt: ahora,
                    primeraVistaAt: postulacion.primeraVistaAt || ahora,
                    version: { increment: 1 }
                }
            });
            if (cambio.count !== 1) throw new ErrorProcesoSeleccion("La información de la candidatura fue modificada por otro usuario. Por favor recarga la página.");
            const postActualizada = await tx.postulacion.findUniqueOrThrow({ where: { id: postulacion.id } });

            // Evento con el mensaje de la empresa
            await tx.postulacionEvento.create({
                data: {
                    postulacionId: postulacion.id,
                    secuencia: postActualizada.version,
                    tipo: "ACEPTADA",
                    actorRol: RolUsuario.EMPRESA,
                    actorId: usuario.id,
                    estatusAnterior: postulacion.estatus,
                    estatusNuevo: EstatusPostulacion.ACEPTADA,
                    mensajePublico: mensaje.limpio,
                    autorMensaje: AutorMensaje.EMPRESA,
                    notaInterna: input.notaInterna || null
                }
            });

            // Revisión monotónica de la bandeja del estudiante
            await tx.$executeRaw`
                INSERT INTO "BandejaEstado" ("usuarioId", "revision", "updatedAt")
                VALUES (${postulacion.estudiante.usuarioId}, 1, NOW())
                ON CONFLICT ("usuarioId")
                DO UPDATE SET "revision" = "BandejaEstado"."revision" + 1, "updatedAt" = NOW()
            `;

            // RN-POS-08: aviso en la campana y correo, con el texto de Joby y el mensaje de la empresa
            const { titulo } = postulacion.vacante;
            const empresaNombre = postulacion.vacante.empresa.nombre_comercial;
            await tx.notificacion.create({
                data: {
                    usuarioId: postulacion.estudiante.usuarioId,
                    titulo: TITULO_SELECCION,
                    mensaje: `${AVISO_SELECCION} «${titulo}», ${empresaNombre}: ${mensaje.limpio}`,
                    enlace: "/mis-postulaciones",
                    tipo: "GENERAL"
                }
            });

            await tx.outboxEvento.create({
                data: {
                    tipo: "CAMBIO_ESTATUS",
                    postulacionId: postulacion.id,
                    destinatarioEmail: postulacion.estudiante.usuario.correo,
                    destinatarioNombre: `${postulacion.estudiante.nombre} ${postulacion.estudiante.apellidoPaterno}`,
                    asunto: `${TITULO_SELECCION}: ${titulo} - ${empresaNombre}`,
                    titulo: TITULO_SELECCION,
                    mensaje: `${AVISO_SELECCION}\n\nMensaje de ${empresaNombre}:\n${mensaje.limpio}\n\nVacante: ${titulo}`,
                    enlace: "/mis-postulaciones",
                    enlaceTexto: "Ver mi postulación",
                    tipoColor: "SUCCESS",
                    claveDeduplicacion: `seleccion:${postulacion.id}:${postActualizada.version}`,
                    notBefore: ahora,
                    estado: "PENDIENTE"
                }
            });
            enviarCorreosAlMomento();

            return { success: true, message: CONFIRMACION_SELECCION };
        });

    } catch (error) {
        if (error instanceof ErrorProcesoSeleccion) return { success: false, error: error.message };
        console.error("Error en seleccionarCandidatoService:", error);
        return {
            success: false,
            error: "Error interno al procesar la selección del candidato."
        };
    }
}

