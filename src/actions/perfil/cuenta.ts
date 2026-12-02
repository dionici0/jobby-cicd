"use server";
import { revalidatePath } from "next/cache";
import { RolUsuario, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { sendEmail } from "@/lib/mail";
import bcrypt from "bcryptjs";
import { sincronizarHitoPerfilEstudiante } from "./_shared";
import { ErrorProcesoSeleccion, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { bloquearCuentaCascada, bloquearCascadasCuenta, omitirOutboxCuenta } from "@/lib/postulaciones/cascadasCuenta";
import { formatearInstante } from "@/lib/fechasChetumal";
import { cerrarProcesosEstudiante } from "@/lib/cuentas/desactivacion";
import { correoBaja } from "@/lib/cuentas/baja";
import { estatusAcademicoSchema } from "@/lib/registro/esquemas";
import { MOTIVO_BAJA_ESTUDIANTE } from "@/lib/reglasPostulacion";
import { claveContrasenaActual, revisarContrasenaConLimite } from "@/lib/auth/contrasenaActual";

const AVISO_CONTRASENA_ACTUAL_INCORRECTA = "La contraseña actual es incorrecta";

/**
 * Configuración → «Datos Personales y Academia». La matrícula no se recibe: solo la escuela la corrige
 * (RN-CTA-20, HZ-21). El estudiante actualiza su estatus y su cuatrimestre (RN-CTA-21).
 */
export async function actualizarConfiguracionEstudiante(data: {
    nombre: string;
    apellidoPaterno: string;
    apellidoMaterno?: string;
    carreraId: number;
    estatus_academico: "ACTIVO" | "EGRESADO";
    periodo_academico?: number | null;
}) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };

    if (!data.nombre.trim()) return { error: "El nombre es requerido" };
    if (!data.apellidoPaterno.trim()) return { error: "El apellido paterno es requerido" };
    const estatus = estatusAcademicoSchema.safeParse({
        estatus_academico: data.estatus_academico,
        periodo_academico: data.periodo_academico == null ? undefined : String(data.periodo_academico),
    });
    if (!estatus.success) return { error: estatus.error.issues[0]?.message ?? "Estatus académico inválido" };
    const esActivo = estatus.data.estatus_academico === "ACTIVO";

    try {
        const usuario = await prisma.user.findUnique({
            where: { id: session.userId },
            include: { estudiante: { include: { carrera: true } } }
        });

        if (!usuario || !usuario.estudiante) {
            return { error: "Estudiante no encontrado" };
        }

        const estudiante = usuario.estudiante;

        // 1. Detección de cambios y validación de Cooldown del Nombre
        const nombreCambio =
            estudiante.nombre !== data.nombre.trim() ||
            estudiante.apellidoPaterno !== data.apellidoPaterno.trim() ||
            (estudiante.apellidoMaterno || "") !== (data.apellidoMaterno?.trim() || "");

        if (nombreCambio) {
            // Verificar cooldown de 30 días
            if (estudiante.nombre_modificado_at) {
                const msTranscurridos = Date.now() - new Date(estudiante.nombre_modificado_at).getTime();
                const diasTranscurridos = msTranscurridos / (1000 * 60 * 60 * 24);
                if (diasTranscurridos < 30) {
                    return { error: "No puedes modificar tu nombre todavía. Cooldown de 30 días activo." };
                }
            }
        }

        // 2. Detección de cambios y validación de Carrera
        const carreraCambio = estudiante.carreraId !== data.carreraId;

        if (carreraCambio) {
            if (estudiante.cambio_carrera_usado) {
                return { error: "Ya has utilizado tu único cambio de carrera permitido." };
            }
        }

        // Preparar datos para actualización.
        // La carrera se conecta por relación: el cliente generado no admite
        // `carreraId` directo en updates verificados.
        const updateData: Prisma.EstudianteUpdateInput = {
            nombre: data.nombre.trim(),
            apellidoPaterno: data.apellidoPaterno.trim(),
            apellidoMaterno: data.apellidoMaterno?.trim() || null,
            carrera: { connect: { id: data.carreraId } },
            // RN-CTA-21: un egresado no tiene cuatrimestre; puede volver a Activo (PM, 2026-11-05)
            estatus_academico: estatus.data.estatus_academico,
            periodo_academico: esActivo ? Number(estatus.data.periodo_academico) : null,
        };

        if (nombreCambio) {
            updateData.nombre_modificado_at = new Date();
        }

        if (carreraCambio) {
            updateData.cambio_carrera_usado = true;
        }

        // Realizar la actualización en la BD
        await prisma.estudiante.update({
            where: { usuarioId: session.userId },
            data: updateData
        });

        // 3. Enviar correo de notificación consolidado
        if (nombreCambio || carreraCambio) {
            let detalles = "Se han realizado cambios de seguridad importantes en tu perfil:\n\n";

            if (nombreCambio) {
                detalles += `* Nombre modificado de:\n  "${estudiante.nombre} ${estudiante.apellidoPaterno} ${estudiante.apellidoMaterno || ""}"\n  a:\n  "${data.nombre.trim()} ${data.apellidoPaterno.trim()} ${data.apellidoMaterno?.trim() || ""}"\n\n`;
            }

            if (carreraCambio) {
                const nuevaCarrera = await prisma.carrera.findUnique({
                    where: { id: data.carreraId }
                });
                detalles += `* Carrera modificada de:\n  "${estudiante.carrera.nombre}"\n  a:\n  "${nuevaCarrera?.nombre || "Nueva Carrera"}"\n\n`;
            }

            await sendEmail({
                to: usuario.correo,
                subject: "Cambios de seguridad en tu cuenta - Joby",
                title: "¡Configuración de Perfil Actualizada!",
                message: `${detalles}Si no realizaste estos cambios, por favor cambia tu contraseña inmediatamente o contacta a soporte.`,
                type: "WARNING"
            });
        }

        await sincronizarHitoPerfilEstudiante(session.userId);
        revalidatePath("/perfil");
        revalidatePath("/inicio");
        return { success: true };
    } catch (error) {
        console.error("Error al actualizar la configuración:", error);
        return { error: "Error interno al actualizar la configuración" };
    }
}

export async function actualizarPasswordEstudiante(data: {
    passwordActual: string;
    passwordNuevo: string;
}) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };

    if (!data.passwordActual || !data.passwordNuevo) {
        return { error: "Todos los campos son obligatorios" };
    }

    if (data.passwordNuevo.length < 8) {
        return { error: "La nueva contraseña debe tener al menos 8 caracteres" };
    }

    try {
        const usuario = await prisma.user.findUnique({
            where: { id: session.userId }
        });

        if (!usuario) return { error: "Usuario no encontrado" };

        // RN-CTA-18 (HZ-98): con el mismo límite de intentos que el login
        const errorContrasena = await revisarContrasenaConLimite(
            claveContrasenaActual(session.userId), usuario.password_hash, data.passwordActual, AVISO_CONTRASENA_ACTUAL_INCORRECTA,
        );
        if (errorContrasena) return { error: errorContrasena };

        const hashed = await bcrypt.hash(data.passwordNuevo, 10);

        // RN-CTA-17: cambiar la contraseña cierra la sesión en todos los dispositivos, incluido este
        await prisma.user.update({
            where: { id: session.userId },
            data: { password_hash: hashed, sesionVersion: { increment: 1 } }
        });

        // Enviar correo de aviso de seguridad
        await sendEmail({
            to: usuario.correo,
            subject: "Tu contraseña ha sido cambiada - Joby",
            title: "¡Contraseña Actualizada!",
            message: `Hola,\n\nTe informamos que la contraseña de tu cuenta en la Bolsa Educativa Joby ha sido actualizada con éxito.\n\nSi no realizaste este cambio, por favor contacta a soporte de inmediato.`,
            type: "WARNING"
        });

        return { success: true };
    } catch (error) {
        console.error("Error al actualizar la contraseña:", error);
        return { error: "Error interno al actualizar la contraseña" };
    }
}

export async function suspenderCuentaEstudiante(data: {
    passwordActual: string;
}) {
    const session = await getSession();
    if (!session) return { error: "No autorizado" };

    if (!data.passwordActual) {
        return { error: "La contraseña es requerida para confirmar" };
    }

    try {
        const usuario = await prisma.user.findUnique({
            where: { id: session.userId },
            include: { estudiante: true }
        });

        if (!usuario) return { error: "Usuario no encontrado" };

        // RN-CTA-18 (HZ-98): con el mismo límite de intentos que el login
        const errorContrasena = await revisarContrasenaConLimite(
            claveContrasenaActual(session.userId), usuario.password_hash, data.passwordActual, AVISO_CONTRASENA_ACTUAL_INCORRECTA,
        );
        if (errorContrasena) return { error: errorContrasena };

        const estudianteId = usuario.estudiante?.id;
        if (!estudianteId) {
            return { error: "Estudiante no encontrado" };
        }

        const fechaLimite = await ejecutarTransaccionSeleccion(async (tx) => {
            const actual = await bloquearCuentaCascada(tx, session.userId);
            // DEC-014: solo una cuenta activa solicita la baja
            if (!actual || actual.rol !== "ESTUDIANTE" || actual.estadoCuenta !== "ACTIVA" ||
                actual.estudiante?.id !== estudianteId ||
                actual.password_hash !== usuario.password_hash ||
                actual.updatedAt.getTime() !== usuario.updatedAt.getTime() ||
                actual.estudiante?.updatedAt.getTime() !== usuario.estudiante?.updatedAt.getTime() ||
                actual.scheduledDeletionAt?.getTime() !== usuario.scheduledDeletionAt?.getTime()) {
                throw new ErrorProcesoSeleccion("Tu cuenta cambió. Inicia sesión de nuevo para confirmar la suspensión.");
            }
            const ids = await bloquearCascadasCuenta(tx, session.userId);
            await omitirOutboxCuenta(tx, ids);
            const ahora = new Date();
            // RN-CTA-12 (DEC-009): no se borra ninguna postulación. Las que estaban en proceso pasan a
            // CANCELADA con el motivo de la baja; si estaba seleccionado, la empresa recibe un aviso en su
            // campana, sin correo (RN-NOT-03). Desde KAN-41 no hay plazas que liberar (DEC-024).
            await cerrarProcesosEstudiante(tx, {
                estudianteId, motivo: MOTIVO_BAJA_ESTUDIANTE,
                actor: { rol: RolUsuario.ESTUDIANTE, usuarioId: session.userId }, ahora,
                avisoSeleccionPorCorreo: false,
            });
            const limite = new Date(ahora.getTime() + 15 * 24 * 60 * 60 * 1000);
            const actualizado = await tx.user.updateMany({
                where: {
                    id: actual.id, rol: "ESTUDIANTE", estadoCuenta: "ACTIVA",
                    password_hash: usuario.password_hash,
                    updatedAt: usuario.updatedAt, scheduledDeletionAt: usuario.scheduledDeletionAt,
                },
                data: { deletedAt: ahora, scheduledDeletionAt: limite, estadoCuenta: "BAJA_SOLICITADA", estadoCuentaAt: ahora },
            });
            if (actualizado.count !== 1) throw new ErrorProcesoSeleccion("Tu cuenta cambió. Vuelve a intentarlo.");
            return limite;
        });

        // 3. Enviar correo de aviso
        const fechaFormateada = formatearInstante(fechaLimite, "larga");

        await sendEmail({
            to: usuario.correo,
            subject: "Aviso: Proceso de eliminación de cuenta iniciado - Joby",
            title: "Proceso de eliminación iniciado",
            message: correoBaja(fechaFormateada),
            type: "WARNING"
        });

        return { success: true };
    } catch (error) {
        console.error("Error al suspender cuenta:", error);
        if (error instanceof ErrorProcesoSeleccion) return { error: error.message };
        return { error: "Error interno al suspender la cuenta" };
    }
}
