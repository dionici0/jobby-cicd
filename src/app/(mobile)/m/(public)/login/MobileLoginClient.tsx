"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
    GraduationCap,
    Mail,
    Loader2,
    ArrowRight,
    KeyRound,
    Sparkles,
    ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { loginAction } from "@/actions/auth";
import { toast } from "sonner";

function MobileLoginContent({ avisoSesion, inicio = "/m/vacantes" }: { avisoSesion?: string | null; inicio?: string }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const redirectParam = searchParams.get("redirect");

    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    // RN-CTA-10/RN-CTA-17: la sesión de este dispositivo se cortó (cuenta desactivada o contraseña cambiada)
    useEffect(() => {
        if (avisoSesion) toast.warning(avisoSesion, { id: "aviso_sesion", duration: 10000 });
    }, [avisoSesion]);

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoading(true);

        const idCarga = toast.loading("Verificando credenciales...");
        const formData = new FormData(event.currentTarget);
        formData.set("tipo", "estudiante");
        if (redirectParam) {
            formData.set("redirect", redirectParam);
        }

        try {
            const result = await loginAction(formData);
            toast.dismiss(idCarga);

            if (result?.error) {
                toast.error("No pudimos iniciar sesión", {
                    description: result.error,
                });
                setLoading(false);
                return;
            }

            if (result && "redirect" in result && result.redirect) {
                // OTP pendiente o intent de postulación: dejar que el server
                // lleve al usuario al lugar correcto.
                router.push(result.redirect);
                return;
            }

            if (result?.success) {
                toast.success("¡Bienvenido a Joby!");
                router.push(inicio);
            }
        } catch {
            toast.dismiss(idCarga);
            toast.error("Error inesperado. Intenta de nuevo.");
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen flex flex-col bg-gradient-to-b from-white via-secondary/30 to-secondary/50">
            {/* HEADER */}
            <header className="px-5 pt-6 pb-3 m-safe-top flex items-center justify-between">
                <Link
                    href="/"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                    ← Volver a Joby
                </Link>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wider">
                    <ShieldCheck className="w-3 h-3" />
                    App oficial
                </div>
            </header>

            {/* HERO */}
            <section className="px-6 pt-4 pb-6 text-center">
                <div className="inline-flex w-16 h-16 rounded-2xl bg-primary text-primary-foreground items-center justify-center mb-4 shadow-lg shadow-primary/20">
                    <GraduationCap className="w-8 h-8" />
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight">
                    Joby Estudiantes
                </h1>
                <p className="mt-1.5 text-sm text-muted-foreground">
                    {/* Sin nombrar funciones que pueden estar apagadas (chat y comunidad, RN-GEN-01) */}
                    Tu perfil de Joby, desde tu teléfono.
                </p>
            </section>

            {/* CARD FORMULARIO */}
            <main className="flex-1 px-5 pb-6">
                <form
                    onSubmit={handleSubmit}
                    className="m-page max-w-md mx-auto bg-card border border-border rounded-3xl p-6 shadow-xl shadow-slate-200/40 space-y-5"
                >
                    <div className="space-y-1.5">
                        <Label
                            htmlFor="email"
                            className="text-xs font-semibold"
                        >
                            Correo institucional
                        </Label>
                        <div className="relative">
                            <Mail className="absolute inset-y-0 left-3.5 my-auto w-4 h-4 text-muted-foreground pointer-events-none" />
                            <Input
                                id="email"
                                name="email"
                                type="email"
                                inputMode="email"
                                autoComplete="email"
                                placeholder="tu.nombre@utchetumal.edu.mx"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="h-12 ps-10 rounded-xl"
                                required
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <Label
                                htmlFor="password"
                                className="text-xs font-semibold"
                            >
                                Contraseña
                            </Label>
                            <Link
                                href="/m/recuperar-contrasena"
                                className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                            >
                                <KeyRound className="w-3 h-3" />
                                ¿Olvidaste?
                            </Link>
                        </div>
                        <PasswordInput
                            id="password"
                            name="password"
                            autoComplete="current-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="h-12 rounded-xl"
                            iconClassName="hover:text-primary focus:text-primary"
                            required
                        />
                    </div>

                    <Button
                        type="submit"
                        disabled={loading}
                        className="w-full h-12 text-base font-bold rounded-xl shadow-md shadow-primary/20"
                    >
                        {loading ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                <span>Verificando...</span>
                            </>
                        ) : (
                            <>
                                <span>Ingresar</span>
                                <ArrowRight className="w-4 h-4 ms-1" />
                            </>
                        )}
                    </Button>

                    <div className="relative my-2">
                        <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t border-border" />
                        </div>
                        <div className="relative flex justify-center">
                            <span className="bg-card px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                o
                            </span>
                        </div>
                    </div>

                    <Link
                        href={`${process.env.NEXT_PUBLIC_APP_URL || ""}/registro`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 w-full h-12 rounded-xl border border-border bg-background hover:bg-secondary/50 text-sm font-semibold transition-colors"
                    >
                        <Sparkles className="w-4 h-4 text-primary" />
                        ¿No tienes cuenta? Regístrate en Joby
                    </Link>
                </form>

                <p className="mt-6 text-center text-[11px] text-muted-foreground px-4 leading-relaxed">
                    Al continuar aceptas los{" "}
                    <Link
                        href={`${process.env.NEXT_PUBLIC_APP_URL || ""}/terminos-y-condiciones`}
                        target="_blank"
                        className="underline font-semibold hover:text-foreground"
                    >
                        Términos y Condiciones
                    </Link>{" "}
                    y el{" "}
                    <Link
                        href={`${process.env.NEXT_PUBLIC_APP_URL || ""}/aviso-de-privacidad`}
                        target="_blank"
                        className="underline font-semibold hover:text-foreground"
                    >
                        Aviso de Privacidad
                    </Link>{" "}
                    de Joby · UT Chetumal.
                </p>
            </main>
        </div>
    );
}

export default function MobileLoginClient({ avisoSesion, inicio }: { avisoSesion?: string | null; inicio?: string }) {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen flex items-center justify-center bg-white">
                    <Loader2 className="w-10 h-10 animate-spin text-primary" />
                </div>
            }
        >
            <MobileLoginContent avisoSesion={avisoSesion} inicio={inicio} />
        </Suspense>
    );
}
