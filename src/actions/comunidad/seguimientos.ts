"use server";

import { logger } from "@/lib/logger";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import {
    existeBloqueoBilateral, obtenerOCrearPerfilComunidad, perfilVisiblePara,
} from "./helpers";
import { revisarLimiteFrecuencia } from "@/lib/comunidad/limiteFrecuencia";
import { AVISO_CUENTA_NO_DISPONIBLE, perfilVisible, SELECT_VISIBILIDAD_PERFIL } from "@/lib/cuentas/visibilidad";
import { estaEncendido, MENSAJE_FUNCION_APAGADA } from "@/lib/interruptores";
import { encodeId } from "@/lib/hash";

/**
 * Establece el estado de seguimiento deseado hacia un perfil objetivo (idempotente).
 * Seguir NO concede chat ni acceso a documentos privados.
 */
export async function establecerSeguimientoAction(input: {
    destinoPerfilId: number;
    seguir: boolean;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida." };
        }

        const rate = await revisarLimiteFrecuencia(usuario.id, "seguimiento");
        if (!rate.permitido) {
            return { error: `Demasiadas acciones de seguimiento. Intenta en ${rate.reintentarEnSegundos}s.` };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene un perfil social asignado." };
        }

        const miPerfilId = resolved.perfil.id;
        const { destinoPerfilId, seguir } = input;

        if (miPerfilId === destinoPerfilId) {
            return { error: "No puedes seguir tu propio perfil." };
        }

        // Verificar existencia del perfil objetivo
        const perfilDestino = await prisma.perfilComunidad.findUnique({
            where: { id: destinoPerfilId },
            select: { empresaId: true, ...SELECT_VISIBILIDAD_PERFIL }
        });

        if (!perfilDestino) {
            return { error: "El perfil que intentas seguir no existe." };
        }

        // RN-GEN-05: solo se sigue a una cuenta activa y, si es empresa, aprobada. Dejar de seguir siempre se
        // puede, para no quedar atado a una cuenta que ya no se muestra.
        if (seguir && !perfilVisible(perfilDestino)) {
            return { error: AVISO_CUENTA_NO_DISPONIBLE };
        }

        // Verificar bloqueo bilateral
        const bloqueado = await existeBloqueoBilateral(miPerfilId, destinoPerfilId);
        if (bloqueado) {
            return { error: "No es posible realizar esta acción debido a un bloqueo activo." };
        }

        if (seguir) {
            await prisma.seguimiento.upsert({
                where: {
                    seguidorPerfilId_seguidoPerfilId: {
                        seguidorPerfilId: miPerfilId,
                        seguidoPerfilId: destinoPerfilId,
                    }
                },
                create: {
                    seguidorPerfilId: miPerfilId,
                    seguidoPerfilId: destinoPerfilId,
                },
                update: {} // Idempotente: si ya existe, no hace nada
            });
        } else {
            await prisma.seguimiento.deleteMany({
                where: {
                    seguidorPerfilId: miPerfilId,
                    seguidoPerfilId: destinoPerfilId,
                }
            });
        }

        // RN-GEN-05: solo cuentan los seguidores que se muestran (y quien mira).
        const conteoSeguidores = await prisma.seguimiento.count({
            where: { seguidoPerfilId: destinoPerfilId, seguidor: perfilVisiblePara(miPerfilId) }
        });

        revalidatePath("/comunidad");
        if (perfilDestino.empresaId) {
            revalidatePath(`/perfil-publico-empresa/${encodeId(perfilDestino.empresaId)}`);
        }

        return {
            success: true,
            siguiendo: seguir,
            conteoSeguidores,
        };
    } catch (error: any) {
        logger.error("Error al establecer seguimiento:", error);
        return { error: "Ocurrió un error al procesar el seguimiento." };
    }
}

/**
 * Establece el estado de bloqueo deseado (idempotente).
 * Si se bloquea a una empresa, el bloqueo abarca a la organización y corta interacciones.
 */
export async function establecerBloqueoAction(input: {
    destinoPerfilId: number;
    bloquear: boolean;
}) {
    if (!estaEncendido("comunidad")) return { error: MENSAJE_FUNCION_APAGADA };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { error: "No autorizado. Sesión inválida." };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { error: "Tu cuenta no tiene un perfil social asignado." };
        }

        const miPerfilId = resolved.perfil.id;
        const { destinoPerfilId, bloquear } = input;

        if (miPerfilId === destinoPerfilId) {
            return { error: "No puedes bloquear tu propio perfil." };
        }

        if (bloquear) {
            await prisma.$transaction(async (tx) => {
                // Registrar el bloqueo de forma idempotente
                await tx.bloqueo.upsert({
                    where: {
                        bloqueadorPerfilId_bloqueadoPerfilId: {
                            bloqueadorPerfilId: miPerfilId,
                            bloqueadoPerfilId: destinoPerfilId,
                        }
                    },
                    create: {
                        bloqueadorPerfilId: miPerfilId,
                        bloqueadoPerfilId: destinoPerfilId,
                    },
                    update: {}
                });

                // Eliminar seguimientos mutuos activos
                await tx.seguimiento.deleteMany({
                    where: {
                        OR: [
                            { seguidorPerfilId: miPerfilId, seguidoPerfilId: destinoPerfilId },
                            { seguidorPerfilId: destinoPerfilId, seguidoPerfilId: miPerfilId },
                        ]
                    }
                });
            });
        } else {
            // Desbloqueo unilateral: solo retira el registro emitido por el actor
            await prisma.bloqueo.deleteMany({
                where: {
                    bloqueadorPerfilId: miPerfilId,
                    bloqueadoPerfilId: destinoPerfilId,
                }
            });
        }

        revalidatePath("/comunidad");
        return {
            success: true,
            bloqueado: bloquear,
            mensaje: bloquear ? "Perfil bloqueado correctamente." : "Perfil desbloqueado."
        };
    } catch (error: any) {
        logger.error("Error al establecer bloqueo:", error);
        return { error: "Ocurrió un error al procesar el bloqueo." };
    }
}

/**
 * Consulta el estado de relación entre el usuario activo y un perfil objetivo.
 */
export async function obtenerEstadoRelacionAction(destinoPerfilId: number) {
    if (!estaEncendido("comunidad")) return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: false };
    try {
        const usuario = await getUsuarioAutenticado();
        if (!usuario) {
            return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: false };
        }

        const resolved = await obtenerOCrearPerfilComunidad(usuario);
        if (!resolved) {
            return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: false };
        }

        const miPerfilId = resolved.perfil.id;
        if (miPerfilId === destinoPerfilId) {
            return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: true };
        }

        const seguimiento = await prisma.seguimiento.findUnique({
            where: {
                seguidorPerfilId_seguidoPerfilId: {
                    seguidorPerfilId: miPerfilId,
                    seguidoPerfilId: destinoPerfilId,
                }
            }
        });

        const bloqueoEmitido = await prisma.bloqueo.findUnique({
            where: {
                bloqueadorPerfilId_bloqueadoPerfilId: {
                    bloqueadorPerfilId: miPerfilId,
                    bloqueadoPerfilId: destinoPerfilId,
                }
            }
        });

        const bloqueoRecibido = await prisma.bloqueo.findUnique({
            where: {
                bloqueadorPerfilId_bloqueadoPerfilId: {
                    bloqueadorPerfilId: destinoPerfilId,
                    bloqueadoPerfilId: miPerfilId,
                }
            }
        });

        return {
            siguiendo: seguimiento !== null,
            bloqueadoPorMi: bloqueoEmitido !== null,
            meTieneBloqueado: bloqueoRecibido !== null,
            esMismoPerfil: false,
        };
    } catch (error: any) {
        logger.error("Error al obtener estado de relación:", error);
        return { siguiendo: false, bloqueadoPorMi: false, meTieneBloqueado: false, esMismoPerfil: false };
    }
}



