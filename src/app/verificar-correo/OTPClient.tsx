"use client"

import { useState, useRef, useEffect, KeyboardEvent, ClipboardEvent } from "react"
import { useRouter } from "next/navigation"
import { reenviarOTPAction, verificarOTPAction, prepararModificacionCorreoAction } from "@/actions/auth"
import { toast } from "sonner"
import { ArrowLeft, Loader2, Mail } from "lucide-react"
import Link from "next/link"
import { useCountdown } from "@/hooks/useCountdown"
import { CACHE_REGISTRO_EMPRESA, CACHE_REGISTRO_ESTUDIANTE } from "@/lib/registro/cacheRegistro"
import { LOGIN_PARA_VERIFICAR, describirEspera } from "@/lib/registro/registroPendiente"
import { esRutaInterna } from "@/lib/rutaInterna"

interface OTPClientProps {
    email: string
    redirect?: string
    initialCooldown?: number
    isInitiallyBlocked?: boolean
    status?: string
}

export default function OTPClient({ 
    email, 
    redirect, 
    initialCooldown = 0, 
    isInitiallyBlocked = false,
    status
}: OTPClientProps) {
    const router = useRouter()
    const [otp, setOtp] = useState<string[]>(Array(6).fill(""))
    const [isVerifying, setIsVerifying] = useState(false)
    const [isResending, setIsResending] = useState(false)
    const [isBlocked, setIsBlocked] = useState(isInitiallyBlocked)
    const { secondsLeft: cooldown, startCountdown } = useCountdown(initialCooldown)
    const inputRefs = useRef<(HTMLInputElement | null)[]>([])

    // Limpiar la URL: la cookie de acceso ya la puso el servidor (registro, login o botón del correo)
    useEffect(() => {
        if (typeof window !== "undefined") {
            const url = new URL(window.location.href)
            if (url.search) {
                window.history.replaceState({}, "", url.pathname)
            }
        }
    }, [])

    // Alerta si el código ya había sido enviado previamente y no ha expirado
    useEffect(() => {
        if (status === "already_sent") {
            toast.info("Ya tienes un código de verificación activo para este correo. Por favor, revísalo en tu bandeja de entrada.", {
                id: "already_sent_toast"
            })
        }
    }, [status])

    // Sincronizar el temporizador si el cooldown inicial cambia
    useEffect(() => {
        if (initialCooldown > 0) {
            startCountdown(initialCooldown)
        }
    }, [initialCooldown, startCountdown])

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
        const val = e.target.value
        if (isNaN(Number(val))) return

        const newOtp = [...otp]
        // Solo toma el ultimo caracter por si logran teclear rapido
        newOtp[index] = val.substring(val.length - 1)
        setOtp(newOtp)

        // Avanzar al siguiente si se escribió un número
        if (val && index < 5 && inputRefs.current[index + 1]) {
            inputRefs.current[index + 1]?.focus()
        }
    }

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
        if (e.key === "Backspace" && !otp[index] && index > 0 && inputRefs.current[index - 1]) {
            // Retroceder en borrado
            inputRefs.current[index - 1]?.focus()
        }
    }

    const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault()
        const pastedData = e.clipboardData.getData("text/plain").trim()
        if (!/^\d+$/.test(pastedData)) return // Ignorar si no son números

        const newOtp = [...otp]
        for (let i = 0; i < pastedData.length && i < 6; i++) {
            newOtp[i] = pastedData[i]
        }
        setOtp(newOtp)
        
        // Enfocar el input correspondiente al final del pegado
        const focusIndex = Math.min(pastedData.length, 5)
        inputRefs.current[focusIndex]?.focus()
    }

    const handleCancel = async () => {
        setIsVerifying(true)
        const res = await prepararModificacionCorreoAction()
        if (res.error) {
            toast.error(res.error)
            setIsVerifying(false)
        } else {
            // "Modificar correo" no borra el registro anterior (RN-CTA-06): el formulario se llena con
            // el borrador guardado, sin la contraseña (HZ-20)
            const target = res.rol === "EMPRESA" ? "/registro?tipo=empresa" : "/registro?tipo=estudiante"
            router.push(target)
        }
    }

    const handleVerifyClick = async () => {
        const fullCode = otp.join("")
        if (fullCode.length < 6) {
            return toast.error("Ingresa el código completo de 6 dígitos.")
        }
        
        setIsVerifying(true)
        const idCarga = toast.loading("Verificando código...")
        
        const res = await verificarOTPAction(fullCode)
        if (res.error) {
            toast.error(res.error, { id: idCarga })
            setIsVerifying(false)
            if ("sinAcceso" in res && res.sinAcceso) {
                router.push(LOGIN_PARA_VERIFICAR)
                return
            }
            // Limpiar inputs para reintentar rápido, o para escribir el código nuevo (RN-CTA-04)
            if (("incorrecto" in res && res.incorrecto) || ("agotado" in res && res.agotado)) {
                 setOtp(Array(6).fill(""))
                 inputRefs.current[0]?.focus()
            }
        } else {
            toast.success("¡Cuenta verificada exitosamente!", { id: idCarga })
            if (typeof window !== "undefined") {
                sessionStorage.removeItem(CACHE_REGISTRO_ESTUDIANTE)
                sessionStorage.removeItem(CACHE_REGISTRO_EMPRESA)
            }
            // RN-CTA-16: el destino que decide el servidor (la vacante guardada o completar el perfil) va primero.
            // RN-CTA-09: el redirect solo si es una ruta interna; si no, el inicio del rol
            const destinoServidor = "redirect" in res ? res.redirect : null
            if (esRutaInterna(destinoServidor)) {
                router.push(destinoServidor)
            } else if (esRutaInterna(redirect)) {
                router.push(redirect)
            } else {
                const target = "rol" in res && res.rol === "EMPRESA" ? "/empresa/inicio" : "/inicio"
                router.push(target)
            }
        }
    }

    const handleResendClick = async () => {
        if (cooldown > 0) return
        setIsResending(true)
        const idCarga = toast.loading("Generando nuevo código...")
        
        const res = await reenviarOTPAction()
        if (res.error) {
            toast.error(res.error, { id: idCarga })
            // Sincronizar el cooldown del cliente con el tiempo restante real devuelto por el servidor
            if ("sinAcceso" in res && res.sinAcceso) {
                router.push(LOGIN_PARA_VERIFICAR)
            } else if ("tiempo_restante" in res && res.tiempo_restante) {
                // DEC-078: tras el cuarto reenvío la espera es de 24 horas, y después vuelve a empezar
                setIsBlocked(Boolean("bloqueado" in res && res.bloqueado))
                startCountdown(res.tiempo_restante)
            }
        } else {
            setIsBlocked(false)
            toast.success("Te hemos enviado un nuevo código al correo.", { id: idCarga })
            startCountdown(60) // Cooldown de 60 segundos
            setOtp(Array(6).fill(""))
            inputRefs.current[0]?.focus()
        }
        setIsResending(false)
    }

    return (
        <div className="bg-white p-8 md:p-10 rounded-3xl shadow-xl w-full max-w-md animate-in fade-in zoom-in-95 duration-500">
            <button 
                onClick={handleCancel}
                disabled={isVerifying || isResending}
                className="inline-flex items-center text-sm font-medium text-gray-400 hover:text-teal-600 transition-colors mb-6 disabled:opacity-50"
            >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Volver
            </button>

            <div className="w-16 h-16 bg-teal-50 rounded-2xl flex items-center justify-center mb-6">
                <Mail className="w-8 h-8 text-teal-600" />
            </div>

            <h1 className="text-2xl font-bold text-gray-900 mb-2">Revisa tu correo</h1>
            <div className="text-gray-500 text-sm mb-8 leading-relaxed">
                Hemos enviado un código seguro de 6 dígitos a la dirección <br/>
                <span className="font-semibold text-teal-700 block my-1">{email}</span>
                <button 
                    onClick={handleCancel}
                    disabled={isVerifying || isResending}
                    className="text-xs text-gray-400 hover:text-teal-600 font-medium underline mt-2 block disabled:opacity-50 transition-colors"
                >
                    ¿Te equivocaste de correo? Modificar correo
                </button>
            </div>

            <div className="flex justify-between gap-2 mb-8">
                {otp.map((digit, index) => (
                    <input
                        key={index}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        ref={(el) => { inputRefs.current[index] = el }}
                        onChange={(e) => handleChange(e, index)}
                        onKeyDown={(e) => handleKeyDown(e, index)}
                        onPaste={handlePaste}
                        disabled={isVerifying}
                        className="w-12 h-14 md:w-14 md:h-16 border-2 border-gray-200 rounded-xl text-center text-2xl font-bold text-gray-800 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/20 transition-all outline-none disabled:opacity-50 disabled:bg-gray-50"
                    />
                ))}
            </div>

            <button
                onClick={handleVerifyClick}
                disabled={isVerifying || otp.join("").length < 6}
                className="w-full h-14 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-lg font-bold shadow-lg transition-all disabled:opacity-50 disabled:hover:bg-teal-600 flex items-center justify-center group"
            >
                {isVerifying ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                ) : (
                    <>Verificar cuenta <ArrowLeft className="w-5 h-5 ml-2 rotate-180 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300" /></>
                )}
            </button>

            <div className="mt-8 text-center">
                <p className="text-sm text-gray-500">
                    ¿No recibiste el correo?{" "}
                    <button 
                        onClick={handleResendClick} 
                        disabled={isResending || isVerifying || cooldown > 0}
                        className="font-bold text-teal-600 hover:underline disabled:opacity-50 disabled:hover:no-underline"
                    >
                        {isResending
                            ? "Enviando..."
                            : cooldown > 0
                                ? isBlocked
                                    ? `Ya pediste varios códigos. Podrás pedir otro en ${describirEspera(cooldown)}`
                                    : `Reenviar en ${describirEspera(cooldown)}`
                                : "Reenviar código"}
                    </button>
                </p>
            </div>
        </div>
    )
}
