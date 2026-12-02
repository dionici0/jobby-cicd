"use server"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcryptjs"
import { sendEmail } from "@/lib/mail"
import { toTitleCase } from "@/lib/toTitleCase"
import { eliminarCuentaNoVerificada } from "@/lib/postulaciones/cascadasCuenta"
import { deshacerRegistroSinCodigoEnviado } from "@/lib/registro/registroSinCodigo"
import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion"
import { describirErroresRegistro, registroEmpresaSchema, type DatosRegistroEmpresa } from "@/lib/registro/esquemas"
import { AVISO_RFC_PENDIENTE, codigoVencido, rutaPantallaCodigo } from "@/lib/registro/registroPendiente"
import { NO_SE_ENVIO_CODIGO, enlaceVerificacion, notaDelCodigo, nuevoCodigo } from "@/lib/registro/codigoVerificacion"
import { establecerCookieRegistroPendiente, responderCorreoRegistrado, type ResultadoRegistro } from "./_registroPendiente"

export async function registrarEmpresa(entrada: DatosRegistroEmpresa): Promise<ResultadoRegistro> {
    try {
        // RN-CTA-07: el servidor revisa todo lo que revisa el formulario; si algo falla, no se crea nada.
        // El correo puede ser de cualquier dominio y se guarda sin espacios y en minúsculas (RN-CTA-02).
        const validacion = registroEmpresaSchema.safeParse(entrada)
        if (!validacion.success) {
            return { success: false, error: describirErroresRegistro(validacion.error) }
        }
        const datos = validacion.data

        // 1. Verificar si el correo ya existe
        const usuarioExistente = await prisma.user.findUnique({
            where: { correo: datos.correo }
        })

        // RN-CTA-06: una cuenta existente no se modifica. Un registro pendiente con su misma contraseña va a
        // la pantalla del código; cualquier otro caso, "ya está registrado"
        if (usuarioExistente) {
            return responderCorreoRegistrado(usuarioExistente, datos.password)
        }

        // 2. Verificar si el RFC ya está en uso
        if (datos.rfc) {
            const rfcExistente = await prisma.empresa.findUnique({
                where: { rfc: datos.rfc },
                include: { usuario: true }
            })

            // Solo un registro pendiente cede su RFC (DEC-074); cualquier otro estado lo conserva
            if (rfcExistente && rfcExistente.usuario.estadoCuenta !== "PENDIENTE") {
                return { success: false, error: "Este RFC ya está registrado por otra empresa." }
            }
            if (rfcExistente) {
                const pendiente = rfcExistente.usuario
                // DEC-074: mientras su código no vence, el registro nuevo no continúa (sin reenviar ni mostrar el otro correo)
                if (!codigoVencido(pendiente.otpExpiresAt)) {
                    return { success: false, error: AVISO_RFC_PENDIENTE }
                }
                // Con el código vencido, se borra ese registro para liberar el RFC
                if (!await eliminarCuentaNoVerificada(pendiente.id, pendiente.otpExpiresAt)) {
                    return { success: false, error: "El registro de este RFC cambió o ya fue verificado. Vuelve a intentarlo." }
                }
            }
        }

        // 3. Encriptar la contraseña
        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(datos.password, salt)

        // 3.5 Generar OTP Inicial (RN-CTA-04: 15 minutos y 5 intentos)
        const codigo = nuevoCodigo()

        // 4. TRANSACCIÓN: Crear Usuario y Perfil Empresa al mismo tiempo
        const nuevoUsuario = await prisma.user.create({
            data: {
                correo: datos.correo,
                password_hash: hashedPassword,
                rol: "EMPRESA",
                aceptaTerminos: true,
                terminosAceptadosAt: new Date(),
                ...codigo,
                ultimo_reenvio_at: new Date(),
                intentos_reenvio: 0,
                empresa: {
                    create: {
                        nombre_comercial: datos.nombre_comercial,
                        rfc: datos.rfc || null,
                        nombre: toTitleCase(datos.nombre),
                        apellidoPaterno: toTitleCase(datos.apellidoPaterno),
                        apellidoMaterno: datos.apellidoMaterno ? toTitleCase(datos.apellidoMaterno) : null,
                        cargo_contacto: toTitleCase(datos.cargo_contacto),
                        // HZ-115: sin fotos todavía, pero como lista vacía y no NULL
                        fotos_empresa: [],
                        // estatus_verificacion queda en SIN_ENVIAR por default
                    }
                }
            }
        })

        // 5. Enviar el código, con la plantilla de todos los correos (RN-NOT-01)
        const envio = await sendEmail({
            to: datos.correo,
            subject: "Tu código de verificación - Joby",
            title: "Verifica tu cuenta de empresa",
            message: "¡Gracias por elegir Joby para conectar con el talento de la UT Chetumal! Para comenzar a publicar vacantes y gestionar tu perfil, ingresa este código de verificación:",
            codigo: codigo.otpCode,
            nota: notaDelCodigo(),
            buttonText: "Ir a verificar mi cuenta",
            buttonUrl: enlaceVerificacion(nuevoUsuario),
            type: "SUCCESS",
        })

        // HZ-96 (PM, 2026-11-23): sin código no hay cuenta. El registro se deshace y el correo y el RFC quedan libres
        if (!envio.success) {
            console.error("No se pudo enviar el código del registro de empresa:", envio.error)
            await deshacerRegistroSinCodigoEnviado(nuevoUsuario.id, codigo.otpExpiresAt)
            return { success: false, error: NO_SE_ENVIO_CODIGO }
        }

        // Este navegador queda con acceso a la pantalla del código (HZ-93)
        await establecerCookieRegistroPendiente(nuevoUsuario)

        return { success: true, redirect: rutaPantallaCodigo() }

    } catch (error: unknown) {
        if (error instanceof ErrorProcesoSeleccion) return { success: false, error: error.message }
        console.error("Error en registro de empresa:", error)
        return { success: false, error: "Ocurrió un error inesperado al registrar la empresa." }
    }
}

