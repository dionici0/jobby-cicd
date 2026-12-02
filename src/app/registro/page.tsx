"use client"

import { Suspense, useState, useEffect, useRef } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import { 
    CheckCircle2, 
    ChevronRight, 
    ArrowLeft, 
    ShieldCheck, 
    Building2, 
    GraduationCap, 
    FileText, 
    Lock,
    ExternalLink,
    Check,
    X,
    Info
} from "lucide-react"
import { registrarEstudiante, verificarCorreoDisponibleRegistro } from "@/actions/registro"
import { registrarEmpresa } from "@/actions/registroEmpresa"
import { useRouter, useSearchParams } from "next/navigation"
import { rutaConRedirect } from "@/lib/rutaInterna"
import { toast } from "sonner"
import {
    camposRegistroEmpresa,
    camposRegistroEstudiante,
    CUATRIMESTRE_MAXIMO,
    validarConfirmacionMatricula,
    validarPeriodoAcademico,
} from "@/lib/registro/esquemas"
import {
    CACHE_REGISTRO_EMPRESA,
    CACHE_REGISTRO_ESTUDIANTE,
    leerBorradorRegistro,
    prepararBorradorRegistro,
} from "@/lib/registro/cacheRegistro"

// ============================================================================
// ESQUEMAS DE VALIDACIÓN: las reglas viven en @/lib/registro/esquemas y el servidor usa las mismas
// (RN-CTA-07). Aquí solo se agrega la confirmación de la contraseña.
// ============================================================================

const registroEstudianteSchema = camposRegistroEstudiante.extend({
    confirmPassword: z.string(),
}).superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
        ctx.addIssue({ code: "custom", message: "Las contraseñas no coinciden", path: ["confirmPassword"] })
    }
    validarConfirmacionMatricula(data, ctx)
    validarPeriodoAcademico(data, ctx)
})

type RegistroEstudianteValues = z.infer<typeof registroEstudianteSchema>

const registroEmpresaSchema = camposRegistroEmpresa.extend({
    confirmPassword: z.string(),
}).superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
        ctx.addIssue({ code: "custom", message: "Las contraseñas no coinciden", path: ["confirmPassword"] })
    }
})

type RegistroEmpresaValues = z.infer<typeof registroEmpresaSchema>

// ============================================================================
// CONFIGURACIÓN DE PASOS DEL WIZARD
// ============================================================================
const PASOS_ESTUDIANTE = [
    { id: 1, titulo: "Acceso", subtitulo: "Credenciales de ingreso", campos: ["correo", "password", "confirmPassword"] },
    { id: 2, titulo: "Identidad", subtitulo: "Matrícula y nombre", campos: ["nombre", "apellidoPaterno", "apellidoMaterno", "matricula", "matriculaConfirmacion"] },
    { id: 3, titulo: "Academia & Privacidad", subtitulo: "Carrera y consentimiento legal", campos: ["carreraId", "estatus_academico", "periodo_academico", "aceptaTerminos"] },
]

const PASOS_EMPRESA = [
    { id: 1, titulo: "Acceso", subtitulo: "Cuenta corporativa", campos: ["correo", "password", "confirmPassword"] },
    { id: 2, titulo: "Empresa & Privacidad", subtitulo: "Datos fiscales y consentimiento", campos: ["nombre_comercial", "rfc", "nombre", "apellidoPaterno", "apellidoMaterno", "cargo_contacto", "aceptaTerminos"] },
]

/**
 * Lee el borrador del formulario sin contraseñas y lo vuelve a guardar así, por si una versión
 * anterior las dejó en el navegador (HZ-20).
 */
function recuperarBorrador(clave: string) {
    const borrador = leerBorradorRegistro(sessionStorage.getItem(clave))
    if (borrador) sessionStorage.setItem(clave, JSON.stringify(borrador))
    else sessionStorage.removeItem(clave)
    return borrador
}

function RegistroContent() {
    const searchParams = useSearchParams()
    const [tipoRegistro, setTipoRegistro] = useState<"estudiante" | "empresa">(
        searchParams.get("tipo") === "empresa" ? "empresa" : "estudiante"
    )
    const [pasoActual, setPasoActual] = useState(1)
    const [isNavigating, setIsNavigating] = useState(false)
    const [modalResumenLegalOpen, setModalResumenLegalOpen] = useState(false)
    const lastActionTime = useRef<number>(0)
    // HZ-100: al llegar al último paso, el foco pasa a su título (el botón "Continuar" deja la página)
    const tituloUltimoPaso = useRef<HTMLHeadingElement>(null)
    const enfocarUltimoPaso = useRef(false)
    const router = useRouter()

    const isEmpresa = tipoRegistro === "empresa"
    const PASOS = isEmpresa ? PASOS_EMPRESA : PASOS_ESTUDIANTE

    // --- FORMULARIO ESTUDIANTE ---
    const formEstudiante = useForm<RegistroEstudianteValues>({
        mode: "onTouched",
        resolver: zodResolver(registroEstudianteSchema) as any,
        defaultValues: {
            estatus_academico: "ACTIVO",
            aceptaTerminos: false,
        }
    })

    // --- FORMULARIO EMPRESA ---
    const formEmpresa = useForm<RegistroEmpresaValues>({
        mode: "onTouched",
        resolver: zodResolver(registroEmpresaSchema) as any,
        defaultValues: {
            aceptaTerminos: false,
        }
    })

    const form = isEmpresa ? formEmpresa : formEstudiante
    const { register, handleSubmit, trigger, formState: { errors }, watch, getValues, setValue, setError, clearErrors } = form as any

    const estatusSeleccionado = !isEmpresa ? formEstudiante.watch("estatus_academico") : null
    const aceptaTerminosValor = watch("aceptaTerminos")

    // Sincronizar borrador de navegación: nunca trae la contraseña, se vuelve a escribir (HZ-20)
    useEffect(() => {
        setPasoActual(1)
        if (typeof window !== "undefined") {
            if (tipoRegistro === "estudiante") {
                const borrador = recuperarBorrador(CACHE_REGISTRO_ESTUDIANTE) as Partial<RegistroEstudianteValues> | null
                formEstudiante.reset(borrador
                    ? { ...borrador, aceptaTerminos: false }
                    : { estatus_academico: "ACTIVO" })
                formEmpresa.reset({})
            } else {
                const borrador = recuperarBorrador(CACHE_REGISTRO_EMPRESA) as Partial<RegistroEmpresaValues> | null
                formEmpresa.reset(borrador
                    ? { ...borrador, aceptaTerminos: false }
                    : {})
                formEstudiante.reset({ estatus_academico: "ACTIVO" })
            }
        }
    }, [tipoRegistro])

    // ===== NAVEGACIÓN ENTRE PASOS =====
    const avanzarPaso = async () => {
        if (isNavigating) return;
        setIsNavigating(true);

        const camposDelPaso = PASOS[pasoActual - 1].campos as any[]
        const pasoValido = await trigger(camposDelPaso)

        if (pasoValido) {
            if (pasoActual === 1) {
                const { password, confirmPassword, correo } = getValues()
                if (password !== confirmPassword) {
                    setError("confirmPassword", { type: "manual", message: "Las contraseñas no coinciden" })
                    setIsNavigating(false)
                    return
                }

                if (isEmpresa) {
                    const verificacionCorreo = await verificarCorreoDisponibleRegistro(correo, password)
                    if (!verificacionCorreo.disponible) {
                        if ("redirect" in verificacionCorreo && verificacionCorreo.redirect) {
                            router.push(verificacionCorreo.redirect)
                            return
                        }
                        setError("correo", {
                            type: "manual",
                            message: verificacionCorreo.error ?? "Este correo ya está registrado en Joby.",
                        })
                        setIsNavigating(false)
                        return
                    }
                }
            }

            if (pasoActual < PASOS.length) {
                const camposSiguientePaso = PASOS[pasoActual].campos as string[]
                clearErrors(camposSiguientePaso)
                if (pasoActual + 1 === PASOS.length) {
                    // HZ-100: "Finalizar y Crear Cuenta" aparece donde estaba "Continuar". El freno de
                    // manejarSubmit descarta el segundo clic de un doble clic, que caería sobre él.
                    lastActionTime.current = Date.now()
                    enfocarUltimoPaso.current = true
                }
                setPasoActual(prev => prev + 1)
            }
        }
        setIsNavigating(false);
    }

    useEffect(() => {
        if (!enfocarUltimoPaso.current) return
        enfocarUltimoPaso.current = false
        tituloUltimoPaso.current?.focus()
    }, [pasoActual])

    const retrocederPaso = () => {
        if (pasoActual > 1) setPasoActual(prev => prev - 1)
    }

    const manejarSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (isNavigating) return;

        const now = Date.now();
        if (now - lastActionTime.current < 600) return;
        lastActionTime.current = now;

        if (pasoActual < PASOS.length) {
            await avanzarPaso()
        } else {
            if (tipoRegistro === "estudiante") {
                await formEstudiante.handleSubmit(onSubmitEstudiante as any)(e)
            } else {
                await formEmpresa.handleSubmit(onSubmitEmpresa as any)(e)
            }
        }
    }

    // ===== SUBMIT ESTUDIANTE =====
    const onSubmitEstudiante = async (data: RegistroEstudianteValues) => {
        if (!data.aceptaTerminos) {
            toast.error("Consentimiento requerido", {
                description: "Debes aceptar el Aviso de Privacidad y Términos para registrarte en Joby."
            })
            return
        }

        const idCarga = toast.loading("Verificando datos y creando tu cuenta...")
        try {
            const redirectUrl = searchParams.get("redirect")
            const respuesta = await registrarEstudiante(data, redirectUrl || undefined)
            if (!respuesta.success) {
                toast.error("No se pudo completar el registro", { description: respuesta.error })
                return
            }

            if (respuesta.redirect) {
                if (typeof window !== "undefined") {
                    sessionStorage.setItem(CACHE_REGISTRO_ESTUDIANTE, JSON.stringify(prepararBorradorRegistro(data)))
                }
                router.push(respuesta.redirect)
            } else {
                toast.success("¡Bienvenido a Joby!", { description: "Revisa tu correo para el código de verificación." })
                router.push(rutaConRedirect("/login", redirectUrl))
            }
        } catch (error) {
            console.error("Error al registrar estudiante:", error)
            toast.error("Error en el registro", { description: "Ocurrió un problema inesperado." })
        } finally {
            toast.dismiss(idCarga)
        }
    }

    // ===== SUBMIT EMPRESA =====
    const onSubmitEmpresa = async (data: RegistroEmpresaValues) => {
        if (!data.aceptaTerminos) {
            toast.error("Consentimiento requerido", {
                description: "La empresa debe aceptar el Aviso de Privacidad y los Términos del Servicio."
            })
            return
        }

        const idCarga = toast.loading("Registrando empresa y enviando código...")
        try {
            const respuesta = await registrarEmpresa(data)
            if (!respuesta.success) {
                toast.error("No se pudo completar el registro", { description: respuesta.error })
                return
            }

            if (respuesta.redirect) {
                if (typeof window !== "undefined") {
                    sessionStorage.setItem(CACHE_REGISTRO_EMPRESA, JSON.stringify(prepararBorradorRegistro(data)))
                }
                router.push(respuesta.redirect)
            } else {
                toast.success("¡Empresa registrada!", { description: "Ya puedes iniciar sesión con tu cuenta." })
                router.push("/login?tipo=empresa")
            }
        } catch (error) {
            console.error("Error al registrar empresa:", error)
            toast.error("Error en el registro", { description: "Ocurrió un problema inesperado." })
        } finally {
            toast.dismiss(idCarga)
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100/70 flex flex-col font-sans text-slate-800 antialiased selection:bg-emerald-500 selection:text-white">
            
            {/* HEADER MINIMALISTA PREMIUM */}
            <header className="px-6 py-4 border-b border-slate-200/80 bg-white/80 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2.5 group">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-extrabold italic shadow-md transition-all duration-300 group-hover:scale-105 ${isEmpresa ? 'bg-gradient-to-br from-indigo-600 to-indigo-800 shadow-indigo-200' : 'bg-gradient-to-br from-emerald-600 to-teal-800 shadow-emerald-200'}`}>
                        UT
                    </div>
                    <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                            <span className="font-black text-xl tracking-tight text-slate-900">Joby</span>
                            <span className="text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Oficial</span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-medium -mt-1 hidden sm:inline">Universidad Tecnológica de Chetumal</span>
                    </div>
                </Link>

                <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 hidden sm:inline">¿Ya tienes cuenta?</span>
                    <Link 
                        href={isEmpresa ? "/login?tipo=empresa" : rutaConRedirect("/login", searchParams.get("redirect"))} 
                        className={`text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-xl border transition-all ${
                            isEmpresa 
                                ? 'border-indigo-200 text-indigo-700 bg-indigo-50/50 hover:bg-indigo-100/70' 
                                : 'border-emerald-200 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100/70'
                        }`}
                    >
                        Iniciar sesión
                    </Link>
                </div>
            </header>

            {/* CONTENEDOR PRINCIPAL */}
            <main className="flex-1 flex flex-col items-center justify-center px-4 py-8 sm:py-12">
                <div className="w-full max-w-2xl bg-white p-6 sm:p-10 rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-200/80 transition-all">

                    {/* TOGGLE SELECTOR ESTUDIANTE / EMPRESA CON MICROINTERACCIÓN */}
                    <div className="flex items-center justify-center mb-8">
                        <div className="inline-flex p-1.5 rounded-2xl bg-slate-100 border border-slate-200/70 w-full max-w-sm relative">
                            <button
                                type="button"
                                onClick={() => setTipoRegistro("estudiante")}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all duration-300 ${
                                    !isEmpresa
                                        ? 'bg-white text-emerald-800 shadow-md shadow-emerald-900/5'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <GraduationCap className={`w-4 h-4 ${!isEmpresa ? 'text-emerald-600' : 'text-slate-400'}`} />
                                Estudiante / Egresado
                            </button>
                            <button
                                type="button"
                                onClick={() => setTipoRegistro("empresa")}
                                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all duration-300 ${
                                    isEmpresa
                                        ? 'bg-white text-indigo-700 shadow-md shadow-indigo-900/5'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <Building2 className={`w-4 h-4 ${isEmpresa ? 'text-indigo-600' : 'text-slate-400'}`} />
                                Empresa / Reclutador
                            </button>
                        </div>
                    </div>

                    {/* CABECERA DINÁMICA */}
                    <div className="mb-8 text-center sm:text-left">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold mb-3 border bg-slate-50 text-slate-600">
                            {isEmpresa ? (
                                <><Building2 className="w-3.5 h-3.5 text-indigo-600" /> Portal Empresarial UTCH</>
                            ) : (
                                <><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Comunidad Universitaria UTCH</>
                            )}
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                            {isEmpresa ? 'Registra tu empresa en Joby' : 'Crea tu perfil universitario en Joby'}
                        </h1>
                        <p className="text-sm text-slate-500 mt-1">
                            {isEmpresa 
                                ? 'Encuentra y contrata a los mejores perfiles de estadías y empleo en Quintana Roo.'
                                : 'Postúlate a vacantes exclusivas, gestiona tus estadías y conecta con empresas formales.'}
                        </p>
                    </div>

                    {/* STEPPER DINÁMICO */}
                    <div className="mb-8">
                        <div className="flex items-center justify-between relative mb-2">
                            <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-slate-100 -z-0 rounded-full" />
                            <div
                                className={`absolute left-0 top-1/2 -translate-y-1/2 h-1 -z-0 rounded-full transition-all duration-500 ${
                                    isEmpresa ? 'bg-indigo-600' : 'bg-emerald-600'
                                }`}
                                style={{ width: `${((pasoActual - 1) / (PASOS.length - 1)) * 100}%` }}
                            />

                            {PASOS.map((paso) => {
                                const isPasado = pasoActual > paso.id;
                                const isActual = pasoActual === paso.id;
                                return (
                                    <div key={paso.id} className="flex flex-col items-center bg-white px-2 z-10">
                                        <div 
                                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all duration-300 border-2 ${
                                                isActual
                                                    ? isEmpresa
                                                        ? 'bg-indigo-600 text-white border-indigo-600 ring-4 ring-indigo-50 shadow-sm'
                                                        : 'bg-emerald-600 text-white border-emerald-600 ring-4 ring-emerald-50 shadow-sm'
                                                    : isPasado
                                                        ? isEmpresa 
                                                            ? 'bg-indigo-100 text-indigo-700 border-indigo-300'
                                                            : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                        : 'bg-white text-slate-400 border-slate-200'
                                            }`}
                                        >
                                            {isPasado ? <Check className="w-4 h-4 stroke-[3]" /> : paso.id}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="flex justify-between px-1 text-[11px] font-semibold text-slate-500">
                            {PASOS.map((paso) => (
                                <span 
                                    key={paso.id}
                                    className={`${pasoActual >= paso.id ? (isEmpresa ? 'text-indigo-900 font-bold' : 'text-emerald-900 font-bold') : 'text-slate-400'}`}
                                >
                                    {paso.titulo}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* ===== FORMULARIO INTERACTIVO ===== */}
                    <form key={tipoRegistro} onSubmit={manejarSubmit} className="space-y-6">

                        {/* ======================================================== */}
                        {/* PASO 1: CUENTA Y ACCESO */}
                        {/* ======================================================== */}
                        <div className={`space-y-4 animate-in fade-in duration-300 ${pasoActual === 1 ? "" : "hidden"}`}>
                            <div className="space-y-1 pb-2 border-b border-slate-100">
                                <h2 className="text-base font-bold text-slate-900">Datos de acceso</h2>
                                <p className="text-xs text-slate-500">Ingresa las credenciales con las que iniciarás sesión en Joby.</p>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="correo" className="text-xs font-bold text-slate-700">
                                    {isEmpresa ? 'Correo Corporativo de Contacto *' : 'Correo Institucional UT Chetumal *'}
                                </Label>
                                <Input
                                    id="correo"
                                    placeholder={isEmpresa ? "recursos.humanos@tuempresa.com" : "usuario@utchetumal.edu.mx"}
                                    {...register("correo")}
                                    className={`h-11 rounded-xl text-sm border-slate-200 focus-visible:ring-2 ${
                                        errors.correo ? "border-rose-400 focus-visible:ring-rose-400" : ""
                                    } ${isEmpresa ? "focus-visible:ring-indigo-500" : "focus-visible:ring-emerald-500"}`}
                                />
                                {errors.correo ? (
                                    <p className="text-xs text-rose-500 font-medium">{(errors.correo as any).message}</p>
                                ) : (
                                    !isEmpresa && (
                                        <p className="text-[11px] text-slate-400">
                                            Requerido: Debe terminar obligatoriamente en <span className="font-semibold text-slate-600">@utchetumal.edu.mx</span>
                                        </p>
                                    )
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                                <div className="space-y-2 relative">
                                    <Label htmlFor="password" className="text-xs font-bold text-slate-700">Contraseña *</Label>
                                    <PasswordInput 
                                        id="password" 
                                        placeholder="Mínimo 8 caracteres" 
                                        {...register("password")} 
                                        className={`h-11 rounded-xl text-sm border-slate-200 ${
                                            isEmpresa ? "focus-visible:ring-indigo-500" : "focus-visible:ring-emerald-500"
                                        }`}
                                        iconClassName={isEmpresa ? "hover:text-indigo-600 focus:text-indigo-600" : "hover:text-emerald-600 focus:text-emerald-600"}
                                    />
                                    {errors.password && <p className="text-xs text-rose-500 font-medium">{(errors.password as any).message}</p>}
                                </div>
                                <div className="space-y-2 relative">
                                    <Label htmlFor="confirmPassword" className="text-xs font-bold text-slate-700">Confirmar contraseña *</Label>
                                    <PasswordInput 
                                        id="confirmPassword" 
                                        placeholder="Repite tu contraseña" 
                                        {...register("confirmPassword")} 
                                        className={`h-11 rounded-xl text-sm border-slate-200 ${
                                            isEmpresa ? "focus-visible:ring-indigo-500" : "focus-visible:ring-emerald-500"
                                        }`}
                                        iconClassName={isEmpresa ? "hover:text-indigo-600 focus:text-indigo-600" : "hover:text-emerald-600 focus:text-emerald-600"}
                                    />
                                    {errors.confirmPassword && <p className="text-xs text-rose-500 font-medium">{(errors.confirmPassword as any).message}</p>}
                                </div>
                            </div>
                        </div>

                        {/* ======================================================== */}
                        {/* ESTUDIANTE: PASO 2 (IDENTIDAD) */}
                        {/* ======================================================== */}
                        {!isEmpresa && (
                            <div className={`space-y-4 animate-in fade-in duration-300 ${pasoActual === 2 ? "" : "hidden"}`}>
                                <div className="space-y-1 pb-2 border-b border-slate-100">
                                    <h2 className="text-base font-bold text-slate-900">Identidad Estudiantil</h2>
                                    <p className="text-xs text-slate-500">Tus datos oficiales para identificarte ante las empresas y la universidad.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="nombre" className="text-xs font-bold text-slate-700">Nombre(s) *</Label>
                                        <Input id="nombre" placeholder="Ej. Diego" {...register("nombre")} className="h-11 rounded-xl text-sm" />
                                        {errors.nombre && <p className="text-xs text-rose-500 font-medium">{(errors.nombre as any).message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="apellidoPaterno" className="text-xs font-bold text-slate-700">Primer Apellido *</Label>
                                        <Input id="apellidoPaterno" placeholder="Ej. Beltrán" {...register("apellidoPaterno")} className="h-11 rounded-xl text-sm" />
                                        {errors.apellidoPaterno && <p className="text-xs text-rose-500 font-medium">{(errors.apellidoPaterno as any).message}</p>}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="apellidoMaterno" className="text-xs font-bold text-slate-700">Segundo Apellido (Opcional)</Label>
                                        <Input id="apellidoMaterno" placeholder="Ej. Can" {...register("apellidoMaterno")} className="h-11 rounded-xl text-sm" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="matricula" className="text-xs font-bold text-slate-700">Matrícula Universitaria (10 dígitos) *</Label>
                                        <Input id="matricula" inputMode="numeric" autoComplete="off" placeholder="Ej. 2300012345" {...register("matricula")} className="h-11 rounded-xl text-sm" />
                                        {errors.matricula && <p className="text-xs text-rose-500 font-medium">{(errors.matricula as any).message}</p>}
                                    </div>
                                </div>

                                {/* RN-CTA-20: se escribe dos veces, sin pegar; después solo la escuela la corrige */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2 md:col-start-2">
                                        <Label htmlFor="matriculaConfirmacion" className="text-xs font-bold text-slate-700">Confirma tu matrícula *</Label>
                                        <Input
                                            id="matriculaConfirmacion"
                                            inputMode="numeric"
                                            autoComplete="off"
                                            placeholder="Escríbela otra vez"
                                            onPaste={(e) => e.preventDefault()}
                                            onDrop={(e) => e.preventDefault()}
                                            {...register("matriculaConfirmacion")}
                                            className="h-11 rounded-xl text-sm"
                                        />
                                        {errors.matriculaConfirmacion
                                            ? <p className="text-xs text-rose-500 font-medium">{String(errors.matriculaConfirmacion.message ?? "")}</p>
                                            : <p className="text-xs text-slate-500">Revísala bien: después solo la escuela puede cambiarla.</p>}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* ESTUDIANTE: PASO 3 (ACADEMIA + PRIVACIDAD & NOTIFICACIONES) */}
                        {/* ======================================================== */}
                        {!isEmpresa && (
                            <div className={`space-y-5 animate-in fade-in duration-300 ${pasoActual === 3 ? "" : "hidden"}`}>
                                <div className="space-y-1 pb-2 border-b border-slate-100">
                                    <h2 ref={tituloUltimoPaso} tabIndex={-1} className="text-base font-bold text-slate-900 outline-none">Perfil Académico y Privacidad</h2>
                                    <p className="text-xs text-slate-500">Selecciona tu carrera y define tus preferencias de privacidad.</p>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="carreraId" className="text-xs font-bold text-slate-700">Carrera en la UT Chetumal *</Label>
                                    <select 
                                        id="carreraId" 
                                        {...register("carreraId")} 
                                        className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                    >
                                        <option value="">Selecciona tu carrera...</option>
                                        <option value="1">TSU en Gastronomía</option>
                                        <option value="2">TSU en Desarrollo de Negocios (área Mercadotecnia)</option>
                                        <option value="3">TSU en Mecatrónica (área Sistemas de Manufactura Flexible)</option>
                                        <option value="4">TSU en Tecnologías de la Información (área Desarrollo de Software Multiplataforma)</option>
                                        <option value="5">Licenciatura en Gastronomía</option>
                                        <option value="6">Licenciatura en Innovación de Negocios y Mercadotecnia</option>
                                        <option value="7">Ingeniería en Mecatrónica</option>
                                        <option value="8">Ingeniería en Desarrollo y Gestión de Software</option>
                                    </select>
                                    {errors.carreraId && <p className="text-xs text-rose-500 font-medium">{(errors.carreraId as any).message}</p>}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="estatus_academico" className="text-xs font-bold text-slate-700">Estatus Académico *</Label>
                                        <select 
                                            id="estatus_academico" 
                                            {...register("estatus_academico")} 
                                            className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                        >
                                            <option value="ACTIVO">Estudiante Activo</option>
                                            <option value="EGRESADO">Egresado</option>
                                        </select>
                                    </div>
                                    {estatusSeleccionado === "ACTIVO" && (
                                        <div className="space-y-2">
                                            <Label htmlFor="periodo_academico" className="text-xs font-bold text-slate-700">Cuatrimestre Cursado *</Label>
                                            <select 
                                                id="periodo_academico" 
                                                {...register("periodo_academico")} 
                                                className="flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                                            >
                                                <option value="">Selecciona...</option>
                                                {[...Array(CUATRIMESTRE_MAXIMO)].map((_, i) => (
                                                    <option key={i + 1} value={i + 1}>{i + 1}º Cuatrimestre</option>
                                                ))}
                                            </select>
                                            {errors.periodo_academico && <p className="text-xs text-rose-500 font-medium">{(errors.periodo_academico as any).message}</p>}
                                        </div>
                                    )}
                                </div>

                                {/* RN-NOT-07 (DEC-057, KAN-43): sin interruptores de alertas; en el MVP no hay preferencias de correo */}
                                {/* CHECKBOX OBLIGATORIO: AVISO DE PRIVACIDAD Y TÉRMINOS */}
                                <div className="pt-2">
                                    <div className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                                        <input
                                            type="checkbox"
                                            id="aceptaTerminosEstudiante"
                                            {...register("aceptaTerminos")}
                                            className="w-4 h-4 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                                        />
                                        <label htmlFor="aceptaTerminosEstudiante" className="text-xs text-slate-600 leading-relaxed cursor-pointer select-none">
                                            <span className="font-semibold text-slate-900 block mb-0.5">Consentimiento Legal Obligatorio</span>
                                            He leído y acepto el{" "}
                                            <Link href="/aviso-de-privacidad" target="_blank" className="font-bold text-emerald-700 underline hover:text-emerald-800">
                                                Aviso de Privacidad
                                            </Link>{" "}
                                            y los{" "}
                                            <Link href="/terminos-y-condiciones" target="_blank" className="font-bold text-emerald-700 underline hover:text-emerald-800">
                                                Términos y Condiciones
                                            </Link>{" "}
                                            de Joby UT Chetumal. Autorizo el tratamiento de mis datos académicos y curriculares para la intermediación laboral.
                                        </label>
                                    </div>
                                    {errors.aceptaTerminos && (
                                        <p className="text-xs text-rose-500 font-semibold mt-1.5 flex items-center gap-1">
                                            <Info className="w-3.5 h-3.5" /> {(errors.aceptaTerminos as any).message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* EMPRESA: PASO 2 (DATOS DE LA EMPRESA + PRIVACIDAD) */}
                        {/* ======================================================== */}
                        {isEmpresa && (
                            <div className={`space-y-5 animate-in fade-in duration-300 ${pasoActual === 2 ? "" : "hidden"}`}>
                                <div className="space-y-1 pb-2 border-b border-slate-100">
                                    <h2 ref={tituloUltimoPaso} tabIndex={-1} className="text-base font-bold text-slate-900 outline-none">Datos Corporativos y Privacidad</h2>
                                    <p className="text-xs text-slate-500">Información para validar la legalidad de la empresa y contacto de reclutamiento.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="nombre_comercial" className="text-xs font-bold text-slate-700">Nombre Comercial de la Empresa *</Label>
                                        <Input id="nombre_comercial" placeholder="Ej. Hotel Fiesta Inn Chetumal" {...register("nombre_comercial")} className="h-11 rounded-xl text-sm" />
                                        {errors.nombre_comercial && <p className="text-xs text-rose-500 font-medium">{(errors.nombre_comercial as any).message}</p>}
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="rfc" className="text-xs font-bold text-slate-700">RFC Corporativo (Opcional)</Label>
                                        <Input id="rfc" placeholder="Ej. XAXX010101000" {...register("rfc")} className="h-11 rounded-xl text-sm uppercase" />
                                        {errors.rfc && <p className="text-xs text-rose-500 font-medium">{(errors.rfc as any).message}</p>}
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-slate-100">
                                    <p className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4 text-indigo-600" />
                                        Datos del Reclutador o Contacto Principal
                                    </p>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="nombre_contacto" className="text-xs font-bold text-slate-700">Nombre(s) *</Label>
                                            <Input id="nombre_contacto" placeholder="Ej. Gabriela" {...register("nombre")} className="h-11 rounded-xl text-sm" />
                                            {errors.nombre && <p className="text-xs text-rose-500 font-medium">{(errors.nombre as any).message}</p>}
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="cargo_contacto" className="text-xs font-bold text-slate-700">Cargo en la Empresa *</Label>
                                            <Input id="cargo_contacto" placeholder="Ej. Coordinadora de Recursos Humanos" {...register("cargo_contacto")} className="h-11 rounded-xl text-sm" />
                                            {errors.cargo_contacto && <p className="text-xs text-rose-500 font-medium">{(errors.cargo_contacto as any).message}</p>}
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-3">
                                        <div className="space-y-2">
                                            <Label htmlFor="apellidoPaterno_empresa" className="text-xs font-bold text-slate-700">Primer Apellido *</Label>
                                            <Input id="apellidoPaterno_empresa" placeholder="Ej. Mendoza" {...register("apellidoPaterno")} className="h-11 rounded-xl text-sm" />
                                            {errors.apellidoPaterno && <p className="text-xs text-rose-500 font-medium">{(errors.apellidoPaterno as any).message}</p>}
                                        </div>
                                        <div className="space-y-2">
                                            <Label htmlFor="apellidoMaterno_empresa" className="text-xs font-bold text-slate-700">Segundo Apellido (Opcional)</Label>
                                            <Input id="apellidoMaterno_empresa" placeholder="Ej. Pech" {...register("apellidoMaterno")} className="h-11 rounded-xl text-sm" />
                                        </div>
                                    </div>
                                </div>

                                {/* RN-NOT-07 (DEC-057, KAN-43): sin interruptores de alertas */}
                                {/* CHECKBOX OBLIGATORIO: AVISO Y TÉRMINOS PARA EMPRESAS */}
                                <div className="pt-2">
                                    <div className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                                        <input
                                            type="checkbox"
                                            id="aceptaTerminosEmpresa"
                                            {...register("aceptaTerminos")}
                                            className="w-4 h-4 mt-0.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 cursor-pointer"
                                        />
                                        <label htmlFor="aceptaTerminosEmpresa" className="text-xs text-slate-600 leading-relaxed cursor-pointer select-none">
                                            <span className="font-semibold text-slate-900 block mb-0.5">Consentimiento Corporativo Obligatorio</span>
                                            Declaro que represento formalmente a la empresa y acepto el{" "}
                                            <Link href="/aviso-de-privacidad" target="_blank" className="font-bold text-indigo-700 underline hover:text-indigo-800">
                                                Aviso de Privacidad
                                            </Link>{" "}
                                            y los{" "}
                                            <Link href="/terminos-y-condiciones" target="_blank" className="font-bold text-indigo-700 underline hover:text-indigo-800">
                                                Términos y Condiciones
                                            </Link>{" "}
                                            de Joby. Me comprometo a publicar ofertas reales sin cobro alguno a los postulantes y a respetar la confidencialidad de sus datos curriculares.
                                        </label>
                                    </div>
                                    {errors.aceptaTerminos && (
                                        <p className="text-xs text-rose-500 font-semibold mt-1.5 flex items-center gap-1">
                                            <Info className="w-3.5 h-3.5" /> {(errors.aceptaTerminos as any).message}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* BOTONES DE NAVEGACIÓN Y SUBMIT */}
                        {/* ======================================================== */}
                        <div className="flex items-center justify-between pt-6 border-t border-slate-100 mt-8">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={retrocederPaso}
                                disabled={pasoActual === 1 || isNavigating}
                                className={`rounded-xl text-xs sm:text-sm font-semibold border-slate-200 hover:bg-slate-100 ${
                                    pasoActual === 1 ? "invisible" : ""
                                }`}
                            >
                                <ArrowLeft className="w-4 h-4 mr-1.5" /> Atrás
                            </Button>

                            {/* HZ-100: con su propia `key` cada uno es otro elemento. Si React reutilizara el
                                de "Continuar", al llegar al último paso se volvería de enviar durante el mismo
                                clic y crearía la cuenta sin mostrar ese paso. */}
                            {pasoActual < PASOS.length ? (
                                <Button
                                    key="continuar"
                                    type="button"
                                    onClick={avanzarPaso}
                                    disabled={isNavigating}
                                    className={`rounded-xl text-xs sm:text-sm font-bold px-6 h-11 transition-all hover:scale-[1.02] shadow-md ${
                                        isEmpresa 
                                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200' 
                                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200'
                                    }`}
                                >
                                    Continuar <ChevronRight className="w-4 h-4 ml-1.5" />
                                </Button>
                            ) : (
                                <Button
                                    key="finalizar"
                                    type="submit"
                                    disabled={
                                        isNavigating || 
                                        formEstudiante.formState.isSubmitting || 
                                        formEmpresa.formState.isSubmitting ||
                                        !aceptaTerminosValor
                                    }
                                    className={`rounded-xl text-xs sm:text-sm font-bold px-8 h-11 transition-all shadow-md ${
                                        !aceptaTerminosValor
                                            ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                                            : isEmpresa
                                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white hover:scale-[1.02] shadow-indigo-200'
                                                : 'bg-emerald-600 hover:bg-emerald-700 text-white hover:scale-[1.02] shadow-emerald-200'
                                    }`}
                                >
                                    {isNavigating || formEstudiante.formState.isSubmitting || formEmpresa.formState.isSubmitting
                                        ? "Creando cuenta..."
                                        : "Finalizar y Crear Cuenta"}
                                </Button>
                            )}
                        </div>
                    </form>

                </div>

                {/* PIE DEL FORMULARIO CON ENLACES RÁPIDOS */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
                    <Link href="/aviso-de-privacidad" target="_blank" className="hover:text-slate-600 transition-colors flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Aviso de Privacidad Integral
                    </Link>
                    <span>•</span>
                    <Link href="/terminos-y-condiciones" target="_blank" className="hover:text-slate-600 transition-colors flex items-center gap-1">
                        <FileText className="w-3 h-3" /> Términos del Servicio
                    </Link>
                </div>
            </main>
        </div>
    )
}

export default function RegistroPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen bg-slate-50 flex items-center justify-center">
                <div className="animate-spin w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full"></div>
            </div>
        }>
            <RegistroContent />
        </Suspense>
    )
}