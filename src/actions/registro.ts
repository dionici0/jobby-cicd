"use server"
import { prisma } from "@/lib/prisma" // Asumo que tienes tu cliente aquí
import bcrypt from "bcryptjs"
import { redirect } from "next/navigation"
import { sendEmail } from "@/lib/mail"
import { toTitleCase } from "@/lib/toTitleCase"
import { leerIntencionPostular, esRutaInternaPermitida, limpiarIntencionPostular } from "@/lib/intentPostulacion"
import { eliminarCuentaNoVerificada } from "@/lib/postulaciones/cascadasCuenta"
import { deshacerRegistroSinCodigoEnviado } from "@/lib/registro/registroSinCodigo"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import {
    correoSchema,
    describirErroresRegistro,
    registroEstudianteSchema,
    type DatosRegistroEstudiante,
} from "@/lib/registro/esquemas"
import { AVISO_MATRICULA_PENDIENTE, codigoVencido, rutaPantallaCodigo } from "@/lib/registro/registroPendiente"
import { NO_SE_ENVIO_CODIGO, enlaceVerificacion, notaDelCodigo, nuevoCodigo } from "@/lib/registro/codigoVerificacion"
import { establecerCookieRegistroPendiente, responderCorreoRegistrado, type ResultadoRegistro } from "./_registroPendiente"

export async function registrarEstudiante(datos: DatosRegistroEstudiante, redirectTarget?: string): Promise<ResultadoRegistro> {
    try {
        // RN-CTA-16: la vacante guardada solo sirve a quien llega al registro desde una vacante (con
        // `redirect`) y si no es de otra cuenta; si no, se descarta para no dársela a otro visitante.
        const intent = await leerIntencionPostular();
        const vieneDeVacante = esRutaInternaPermitida(redirectTarget ?? "");
        const intentDeEsteRegistro = vieneDeVacante && intent?.usuarioId === undefined && esRutaInternaPermitida(intent?.redirect ?? "")
            ? intent : null;
        if (intent && !intentDeEsteRegistro) await limpiarIntencionPostular();
        const destinoFinal = intentDeEsteRegistro?.redirect ?? (vieneDeVacante ? redirectTarget ?? "" : "");

        // RN-CTA-07: el servidor revisa todo lo que revisa el formulario; si algo falla, no se crea nada
        const validacion = registroEstudianteSchema.safeParse(datos)
        if (!validacion.success) {
            return { success: false, error: describirErroresRegistro(validacion.error) }
        }
        const registro = validacion.data

        // 1. Verificar si el correo ya existe
        const usuarioExistente = await prisma.user.findUnique({
            where: { correo: registro.correo }
        })

        // RN-CTA-06: una cuenta existente no se modifica. Un registro pendiente con su misma contraseña va a
        // la pantalla del código; cualquier otro caso, "ya está registrado"
        if (usuarioExistente) {
            return responderCorreoRegistrado(usuarioExistente, registro.password, destinoFinal || undefined)
        }

        // 1.5 Verificar si la matrícula ya está en uso por otro alumno
        const matriculaExistente = await prisma.estudiante.findUnique({
            where: { matricula: registro.matricula },
            include: { usuario: true }
        })

        // Solo un registro pendiente cede su matrícula (DEC-074); cualquier otro estado la conserva
        if (matriculaExistente && matriculaExistente.usuario.estadoCuenta !== "PENDIENTE") {
            return { success: false, error: "Esta matrícula ya está registrada por otro alumno." }
        }
        if (matriculaExistente) {
            const pendiente = matriculaExistente.usuario
            // DEC-074: mientras su código no vence, el registro nuevo no continúa (sin reenviar ni mostrar el otro correo)
            if (!codigoVencido(pendiente.otpExpiresAt)) {
                return { success: false, error: AVISO_MATRICULA_PENDIENTE }
            }
            // Con el código vencido, se borra ese registro para liberar la matrícula
            if (!await eliminarCuentaNoVerificada(pendiente.id, pendiente.otpExpiresAt)) {
                return { success: false, error: "El registro de esta matrícula cambió o ya fue verificado. Vuelve a intentarlo." }
            }
        }

        const carreraId = Number(registro.carreraId)
        const carrera = await prisma.carrera.findUnique({ where: { id: carreraId }, select: { id: true } })
        if (!carrera) {
            return { success: false, error: "Selecciona una carrera válida." }
        }

        // 2. Encriptar la contraseña
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(registro.password, salt)

        // 3. Buscar la Universidad (Para vincular al estudiante)
        const universidad = await prisma.universidad.findFirst({
            where: { siglas: 'UTCH' }
        })

        if (!universidad) {
            return { success: false, error: "Error de configuración: Universidad no encontrada." }
        }

        // 5. Generar OTP Inicial para el nuevo usuario (RN-CTA-04: 15 minutos y 5 intentos)
        const codigo = nuevoCodigo()

        // 6. TRANSACCIÓN: Crear Usuario y Perfil Estudiante
        const nuevoUsuario = await prisma.user.create({
            data: {
                correo: registro.correo,
                password_hash: hashedPassword,
                rol: "ESTUDIANTE",
                aceptaTerminos: true,
                terminosAceptadosAt: new Date(),
                ...codigo,
                ultimo_reenvio_at: new Date(),
                intentos_reenvio: 0,
                estudiante: {
                    create: {
                        nombre: toTitleCase(registro.nombre),
                        apellidoPaterno: toTitleCase(registro.apellidoPaterno),
                        apellidoMaterno: registro.apellidoMaterno
                            ? toTitleCase(registro.apellidoMaterno)
                            : null,
                        matricula: registro.matricula,
                        estatus_academico: registro.estatus_academico,
                        // Un egresado no tiene cuatrimestre (RN-CTA-21)
                        periodo_academico: registro.estatus_academico === "ACTIVO" ? Number(registro.periodo_academico) : null,
                        universidadId: universidad.id,
                        carreraId
                    }
                }
            }
        })

        // 7. Enviar el código
        const resMail = await sendEmail({
            to: registro.correo,
            subject: 'Tu código de verificación - Joby',
            title: '¡Bienvenido a la bolsa de trabajo!',
            message: "Casi todo está listo. Para completar la creación de tu cuenta, por favor verifica tu correo ingresando este código de 6 dígitos:",
            codigo: codigo.otpCode,
            nota: notaDelCodigo(),
            buttonText: "Ir a verificar mi cuenta",
            buttonUrl: enlaceVerificacion(nuevoUsuario),
            type: "SUCCESS"
        })

        // HZ-96 (PM, 2026-11-23): sin código no hay cuenta. El registro se deshace y se puede reintentar al momento
        if (!resMail.success) {
            console.error("No se pudo enviar el código del registro:", resMail.error)
            await deshacerRegistroSinCodigoEnviado(nuevoUsuario.id, codigo.otpExpiresAt)
            return { success: false, error: NO_SE_ENVIO_CODIGO }
        }

        // Este navegador queda con acceso a la pantalla del código (HZ-93)
        await establecerCookieRegistroPendiente(nuevoUsuario)

        return { success: true, redirect: rutaPantallaCodigo({ redirect: destinoFinal || undefined }) }

    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { success: false, error: error.message }
        // En Next.js 13/14, si tiramos un redirect, tira un error llamado NEXT_REDIRECT
        // Para no bloquearlo:
        if (error instanceof Error && error.message === "NEXT_REDIRECT") {
            throw error;
        }

        console.error("Error completo en registro:", error)
        return { success: false, error: "Error interno al procesar el registro. Intenta de nuevo." }
    }
}

/**
 * Paso 1 del registro de empresa: el correo debe ser válido, de cualquier dominio, y no estar
 * registrado (RN-CTA-02, RN-EMP-02). Si es de un registro pendiente, con su misma contraseña lleva a
 * la pantalla del código; con otra, dice lo mismo que con una cuenta verificada (RN-CTA-06, HZ-93).
 */
export async function verificarCorreoDisponibleRegistro(correo: string, password: string) {
    try {
        const validacion = correoSchema.safeParse(correo);
        if (!validacion.success) {
            return { disponible: false as const, error: validacion.error.issues[0].message };
        }
        const correoNormalizado = validacion.data;

        const usuarioExistente = await prisma.user.findUnique({
            where: { correo: correoNormalizado },
        })

        if (!usuarioExistente) {
            return { disponible: true as const }
        }

        const resultado = await responderCorreoRegistrado(usuarioExistente, typeof password === "string" ? password : "")
        return resultado.success
            ? { disponible: false as const, redirect: resultado.redirect }
            : { disponible: false as const, error: resultado.error }
    } catch (error) {
        console.error("Error al verificar correo en registro:", error)
        return { disponible: false as const, error: "No se pudo verificar el correo. Intenta de nuevo." }
    }
}
