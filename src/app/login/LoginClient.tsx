"use client"

import { Suspense, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PasswordInput } from "@/components/ui/password-input"
import { Label } from "@/components/ui/label"
import {
  Briefcase,
  GraduationCap,
  Building2,
  AlertTriangle,
  Loader2,
  Mail,
  Lock,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  Users,
  Code2,
  UtensilsCrossed,
  Cpu,
  TrendingUp,
} from "lucide-react"
import { loginAction, reactivarCuentaAction } from "@/actions/auth"
import { toast } from "sonner"
import { AVISO_INICIA_SESION_PARA_VERIFICAR } from "@/lib/registro/registroPendiente"
import { destinoInterno, rutaConRedirect } from "@/lib/rutaInterna"
import { LogoJoby } from "@/components/LogoJoby"
import {
  AVISO_LOGIN_CORREO_CAMBIADO, AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE, TEXTO_LOGIN_CORREO_CAMBIADO,
  TEXTO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE,
} from "@/lib/empresas/avisosCambioCorreo"

function LoginContent({ avisoSesion }: { avisoSesion?: string | null }) {
  const searchParams = useSearchParams()
  const [tipoLogin, setTipoLogin] = useState<"estudiante" | "empresa">(
    searchParams.get("tipo") === "empresa" ? "empresa" : "estudiante"
  )
  const [loading, setLoading] = useState(false)
  const [suspendedInfo, setSuspendedInfo] = useState<{ email: string; scheduledDeletionAt: string } | null>(null)
  const [showReactivateModal, setShowReactivateModal] = useState(false)
  const [reactivationPassword, setReactivationPassword] = useState("")
  const [reactivationLoading, setReactivationLoading] = useState(false)
  const router = useRouter()

  const isEmpresa = tipoLogin === "empresa"

  // HZ-93: la pantalla del código pide iniciar sesión a quien llega sin acceso al registro
  const aviso = searchParams.get("aviso")
  // RN-EMP-16: la empresa acaba de cambiar su correo; su sesión se cerró a propósito
  const correoCambiado = aviso === AVISO_LOGIN_CORREO_CAMBIADO || aviso === AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE
  useEffect(() => {
    if (aviso === "verificar") toast.info(AVISO_INICIA_SESION_PARA_VERIFICAR, { id: "aviso_verificar" })
    if (aviso === AVISO_LOGIN_CORREO_CAMBIADO) toast.success(TEXTO_LOGIN_CORREO_CAMBIADO, { id: "aviso_correo", duration: 15000 })
    if (aviso === AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE) {
      toast.warning(TEXTO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE, { id: "aviso_correo", duration: 15000 })
    }
  }, [aviso])

  // RN-CTA-10/RN-CTA-17: la sesión de este navegador se cortó (cuenta desactivada o contraseña cambiada). Tras un
  // cambio de correo ya lo explica el aviso de arriba.
  useEffect(() => {
    if (avisoSesion && !correoCambiado) toast.warning(avisoSesion, { id: "aviso_sesion", duration: 10000 })
  }, [avisoSesion, correoCambiado])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)

    const idCarga = toast.loading("Verificando credenciales...")
    const formData = new FormData(event.currentTarget)
    formData.set("tipo", tipoLogin)
    const redirectParam = searchParams.get("redirect")
    if (redirectParam) {
      formData.set("redirect", redirectParam)
    }
    const result = await loginAction(formData)

    if (result?.error) {
      toast.dismiss(idCarga)
      toast.error("Error de inicio de sesión", {
        description: result.error,
      })
      setLoading(false)
    } else if ((result as any)?.redirect) {
      toast.dismiss(idCarga)
      router.push((result as any).redirect)
    } else if ((result as any)?.suspended) {
      toast.dismiss(idCarga)
      setSuspendedInfo({
        email: (result as any).email || "",
        scheduledDeletionAt: (result as any).scheduledDeletionAt || "",
      })
      setShowReactivateModal(true)
      setLoading(false)
    } else if (result?.success) {
      toast.success("¡Bienvenido a Joby!", { id: idCarga })
      // RN-CTA-09: solo rutas internas; cualquier otra lleva al inicio del rol
      router.push(destinoInterno(redirectParam, result.rol === "EMPRESA" ? "/empresa/inicio" : "/inicio"))
    }
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col font-sans text-slate-900 bg-white selection:bg-emerald-100 selection:text-emerald-900">
      {/* 1. HEADER */}
      <header className="px-6 py-3.5 border-b border-slate-100 sticky top-0 bg-white/85 backdrop-blur-md z-50 transition-all shrink-0">
        <div className="container mx-auto flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold italic shadow-xs transition-colors ${
                isEmpresa ? "bg-indigo-600 group-hover:bg-indigo-700" : "bg-emerald-600 group-hover:bg-emerald-700"
              }`}
            >
              UT
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-xl tracking-tight text-slate-900">Joby</span>
              <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                · UT Chetumal
              </span>
            </div>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-emerald-700 transition-colors py-1.5 px-3 rounded-lg hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver al Inicio</span>
          </Link>
        </div>
      </header>

      {/* 2. MAIN SPLIT SECTION */}
      <main className="flex-1 flex flex-col lg:flex-row relative overflow-hidden min-h-0">
        {/* Subtle background blur spot on mobile */}
        <div
          className={`absolute top-0 left-1/2 -translate-x-1/2 w-80 h-80 rounded-full blur-3xl pointer-events-none -z-10 lg:hidden transition-colors duration-500 ${
            isEmpresa ? "bg-indigo-100/40" : "bg-emerald-100/40"
          }`}
        />

        {/* COLUMNA FORMULARIO (Se desliza suavemente hacia la derecha en modo Empresa) */}
        <div
          className={`w-full lg:w-1/2 p-6 sm:p-8 lg:p-10 xl:p-12 flex flex-col justify-center bg-white z-20 overflow-y-auto lg:overflow-y-visible no-scrollbar transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isEmpresa ? "lg:translate-x-full" : "lg:translate-x-0"
          }`}
        >
          <div className="w-full max-w-md mx-auto">
          {/* TOGGLE ESTUDIANTE / EMPRESA */}
          <div className="flex items-center justify-center mb-8">
            <div className="flex bg-slate-100/90 p-1.5 rounded-2xl w-full max-w-sm border border-slate-200/60 shadow-xs">
              <button
                type="button"
                onClick={() => setTipoLogin("estudiante")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all duration-300 cursor-pointer ${
                  !isEmpresa
                    ? "bg-white text-emerald-700 shadow-sm border border-slate-200/50 scale-[1.02]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Estudiante
              </button>
              <button
                type="button"
                onClick={() => setTipoLogin("empresa")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all duration-300 cursor-pointer ${
                  isEmpresa
                    ? "bg-white text-indigo-700 shadow-sm border border-slate-200/50 scale-[1.02]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Building2 className="w-4 h-4" />
                Empresa
              </button>
            </div>
          </div>

          {/* CABECERA FORMULARIO */}
          <div className="mb-8 text-center lg:text-left space-y-2">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
              Iniciar sesión
            </h1>
            <p className="text-slate-500 text-sm sm:text-base leading-relaxed">
              {isEmpresa
                ? "Introduce los datos de tu empresa para administrar tus ofertas laborales."
                : "Introduce tu correo institucional para acceder a tus estadías y postulaciones."}
            </p>
          </div>

          {/* FORMULARIO */}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                {isEmpresa ? "Correo Electrónico de la Empresa" : "Correo Institucional o Personal"}
              </Label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder={isEmpresa ? "contacto@tuempresa.com" : "tu.nombre@utchetumal.edu.mx"}
                  className={`h-12 pl-10 rounded-xl bg-slate-50/50 border-slate-200 text-slate-900 placeholder:text-slate-400 transition-all ${
                    isEmpresa
                      ? "focus-visible:ring-indigo-600 focus-visible:border-indigo-600 focus-visible:bg-white"
                      : "focus-visible:ring-emerald-600 focus-visible:border-emerald-600 focus-visible:bg-white"
                  }`}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-xs font-semibold text-slate-700">
                  Contraseña
                </Label>
                <Link
                  href="/recuperar-contrasena"
                  className={`text-xs font-semibold hover:underline transition-colors ${
                    isEmpresa ? "text-indigo-600 hover:text-indigo-700" : "text-emerald-700 hover:text-emerald-800"
                  }`}
                >
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
              <div className="relative">
                <PasswordInput
                  id="password"
                  name="password"
                  placeholder="••••••••"
                  className={`h-12 rounded-xl bg-slate-50/50 border-slate-200 text-slate-900 transition-all ${
                    isEmpresa
                      ? "focus-visible:ring-indigo-600 focus-visible:border-indigo-600 focus-visible:bg-white"
                      : "focus-visible:ring-emerald-600 focus-visible:border-emerald-600 focus-visible:bg-white"
                  }`}
                  iconClassName={
                    isEmpresa
                      ? "hover:text-indigo-600 focus:text-indigo-600"
                      : "hover:text-emerald-700 focus:text-emerald-700"
                  }
                  required
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className={`w-full h-12 text-base font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 ${
                isEmpresa
                  ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20 hover:shadow-lg hover:shadow-indigo-600/30"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20 hover:shadow-lg hover:shadow-emerald-600/30"
              }`}
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Verificando credenciales...</span>
                </>
              ) : (
                <>
                  <span>{isEmpresa ? "Ingresar como Empresa" : "Ingresar a Joby"}</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </form>

          {/* FOOTER DEL FORMULARIO */}
          <div className="mt-8 text-center text-sm text-slate-500 border-t border-slate-100 pt-6">
            ¿Aún no tienes cuenta?{" "}
            <Link
              href={isEmpresa ? "/registro?tipo=empresa" : rutaConRedirect("/registro", searchParams.get("redirect"))}
              className={`font-bold hover:underline transition-colors ${
                isEmpresa ? "text-indigo-600 hover:text-indigo-700" : "text-emerald-700 hover:text-emerald-800"
              }`}
            >
              Regístrate gratis aquí
            </Link>
          </div>
          </div>
        </div>

        {/* COLUMNA SHOWCASE (Se desliza suavemente hacia la izquierda en modo Empresa) */}
        <div
          className={`hidden lg:flex w-1/2 items-center justify-center p-8 lg:p-10 xl:p-14 relative overflow-hidden bg-slate-950 text-white select-none z-10 transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isEmpresa ? "lg:-translate-x-full" : "lg:translate-x-0"
          }`}
        >
          {/* Ambient Glow Orbs (Suaves y elegantes) */}
          <div
            className={`absolute top-1/4 -right-10 w-96 h-96 rounded-full blur-[130px] opacity-20 pointer-events-none transition-all duration-700 ${
              isEmpresa ? "bg-indigo-500" : "bg-emerald-500"
            }`}
          />
          <div
            className={`absolute -bottom-10 left-10 w-80 h-80 rounded-full blur-[120px] opacity-15 pointer-events-none transition-all duration-700 ${
              isEmpresa ? "bg-cyan-500" : "bg-teal-500"
            }`}
          />

          {/* Minimalist Grid Pattern Background */}
          <div className="absolute inset-0 bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

          {/* Contenido con amplio espacio negativo */}
          <div className="relative z-10 max-w-md w-full space-y-6">
            <LogoJoby tamano={64} className="ring-4 ring-white/10" />

            {/* Tag superior discreto */}
            <div className="space-y-2.5">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider transition-colors ${
                  isEmpresa ? "text-indigo-400" : "text-emerald-400"
                }`}
              >
                {isEmpresa ? "Portal Empresarial" : "Bolsa de Trabajo Oficial"}
              </span>

              <h2 className="text-3xl xl:text-4xl font-black tracking-tight leading-[1.15]">
                {isEmpresa ? (
                  <>
                    El talento universitario,{" "}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-indigo-200">
                      para tu empresa.
                    </span>
                  </>
                ) : (
                  <>
                    Tu futuro profesional,{" "}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-200">
                      con respaldo de la UT.
                    </span>
                  </>
                )}
              </h2>

              <p className="text-slate-400 text-sm leading-relaxed">
                {isEmpresa
                  ? "Conecta directamente con alumnos de las 4 carreras de la UT Chetumal para estadías y contrataciones."
                  : "Postúlate a estadías y empleos de empresas que revisa la UT Chetumal."}
              </p>
            </div>

            {/* Carreras de la UT. HZ-119 (criterio de DEC-086): sin «100% Convenios Acreditados», «Validación
                Universitaria» ni «Vinculación Inmediata», que no se pueden comprobar */}
            <div className="p-6 rounded-2xl bg-white/[0.03] backdrop-blur-xl border border-white/10 space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
                <span>Carreras oficiales UT Chetumal</span>
                <span className={isEmpresa ? "text-indigo-400" : "text-emerald-400"}>
                  8 Programas
                </span>
              </div>

              {/* 8 Carreras en pastillas limpias */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  TSU en Gastronomía
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  TSU en Negocios
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  TSU en Mecatrónica
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  TSU en TI
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  Lic. en Gastronomía
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  Lic. en Negocios
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  Ing. en Mecatrónica
                </div>
                <div className="px-3 py-2 rounded-xl bg-white/[0.04] text-slate-300 border border-white/5 truncate">
                  Ing. de Software
                </div>
              </div>
            </div>


          </div>
        </div>
      </main>

      {/* Modal de Reactivación de Cuenta */}
      {showReactivateModal && suspendedInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl p-8 border border-slate-100 animate-in zoom-in-95 duration-200 space-y-6">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="w-8 h-8" />
              <h3 className="text-xl font-black">Cuenta Suspendida</h3>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              {/* HZ-89: el último día para reactivar es el que dice el aviso; la cuenta se borra al terminar ese día */}
              Tu cuenta se encuentra suspendida temporalmente. Tienes hasta el{" "}
              <span className="font-bold text-slate-900">{suspendedInfo.scheduledDeletionAt}</span> para reactivarla;
              después se borra definitivamente. Tus postulaciones canceladas seguirán canceladas.
            </p>

            <p className="text-sm text-slate-600">
              ¿Deseas cancelar el proceso de eliminación y reactivar tu cuenta ahora? Ingresa tu contraseña para confirmar:
            </p>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="reactivationPassword">Contraseña *</Label>
                <PasswordInput
                  id="reactivationPassword"
                  value={reactivationPassword}
                  onChange={(e) => setReactivationPassword(e.target.value)}
                  placeholder="••••••••"
                  className="border-slate-200 focus-visible:ring-emerald-600"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowReactivateModal(false)
                  setSuspendedInfo(null)
                  setReactivationPassword("")
                }}
                className="w-full sm:w-1/2 h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs sm:text-sm font-bold transition-all border border-slate-200 cursor-pointer"
              >
                No, mantener suspendida
              </button>
              <button
                type="button"
                disabled={!reactivationPassword || reactivationLoading}
                onClick={async () => {
                  setReactivationLoading(true)
                  const idCarga = toast.loading("Reactivando cuenta...")
                  const formData = new FormData()
                  formData.set("email", suspendedInfo.email)
                  formData.set("password", reactivationPassword)
                  try {
                    const res = await reactivarCuentaAction(formData)
                    if (res?.error) {
                      toast.error(res.error, { id: idCarga })
                    } else {
                      toast.success("¡Bienvenido de nuevo a Joby! Cuenta reactivada.", { id: idCarga })
                      router.push(res.rol === "EMPRESA" ? "/empresa/inicio" : "/inicio")
                    }
                  } catch (err) {
                    toast.error("Ocurrió un error inesperado al reactivar la cuenta.", { id: idCarga })
                  } finally {
                    setReactivationLoading(false)
                    setShowReactivateModal(false)
                    setSuspendedInfo(null)
                    setReactivationPassword("")
                  }
                }}
                className="w-full sm:w-1/2 h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs sm:text-sm font-bold transition-all shadow-lg shadow-emerald-100 disabled:shadow-none cursor-pointer flex items-center justify-center gap-2"
              >
                {reactivationLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                Sí, reactivar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default function LoginClient({ avisoSesion }: { avisoSesion?: string | null }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-white">
          <Loader2 className="w-10 h-10 animate-spin text-emerald-600" />
        </div>
      }
    >
      <LoginContent avisoSesion={avisoSesion} />
    </Suspense>
  )
}