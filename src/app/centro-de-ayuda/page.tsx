"use client"

import { useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { ArrowLeft, HelpCircle, Send, Loader2, Mail, CheckCircle2 } from "lucide-react"
import PublicHelpCenter from "@/components/PublicHelpCenter"
import { enviarConsultaSoporteAction } from "@/actions/soporte"

export default function CentroAyudaPage() {
    const [sendingForm, setSendingForm] = useState(false)
    const [enviado, setEnviado] = useState(false)

    const handleSubmitSupport = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        if (sendingForm) return

        const form = e.currentTarget
        const formData = new FormData(form)
        const input = {
            nombre: String(formData.get("nombre") ?? ""),
            correo: String(formData.get("correo") ?? ""),
            tipoPersona: (formData.get("tipoPersona") as string) ?? "",
            mensaje: String(formData.get("mensaje") ?? ""),
            sitioWeb: String(formData.get("campo_extra_x") ?? ""),
        };

        const tipoPersona = (["ESTUDIANTE", "EMPRESA", "ADMINISTRATIVO", "OTRO"] as const).find(
            (opcion) => opcion === input.tipoPersona,
        );
        if (!tipoPersona) {
            toast.error("Selecciona el tipo de perfil que mejor describe tu consulta.");
            return;
        }

        setSendingForm(true);
        const idCarga = toast.loading("Enviando tu consulta…");
        const result = await enviarConsultaSoporteAction({ ...input, tipoPersona });
        toast.dismiss(idCarga);
        setSendingForm(false);

        if (result.ok) {
            toast.success("Consulta recibida", {
                description: "El equipo de Vinculación la revisará y te contactará al correo proporcionado.",
            });
            setEnviado(true);
            form.reset();
        } else {
            toast.error(result.error ?? "No pudimos registrar tu consulta. Intenta de nuevo.");
        }
    }

    return (
        <div className="min-h-screen flex flex-col font-sans text-foreground bg-background transition-colors duration-300">
            <header className="px-6 py-4 border-b border-border flex items-center justify-between sticky top-0 bg-background/90 backdrop-blur-md z-50">
                <Link href="/" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold italic bg-emerald-600 shadow-xs">UT</div>
                    <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-xl tracking-tight text-foreground">Joby</span>
                        <span className="text-xs text-muted-foreground font-medium hidden sm:inline">· UT Chetumal</span>
                    </div>
                </Link>
                <Link href="/">
                    <Button variant="ghost" className="gap-2 text-sm">
                        <ArrowLeft className="w-4 h-4" /> Volver al Inicio
                    </Button>
                </Link>
            </header>

            <section className="py-16 bg-gradient-to-tr from-teal-50/20 via-background to-indigo-50/20 border-b border-slate-100">
                <div className="container mx-auto px-6 max-w-4xl text-center space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20">
                        <HelpCircle className="w-3.5 h-3.5" />
                        CENTRO DE SOPORTE Y AYUDA
                    </div>
                    <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-800">
                        ¿Tienes dudas antes de registrarte?
                    </h1>
                    <p className="text-slate-500 max-w-xl mx-auto text-sm md:text-base leading-relaxed">
                        Encuentra respuestas rápidas en las preguntas frecuentes o escríbenos. Tu mensaje llega al equipo de Vinculación de la UT Chetumal.
                    </p>
                </div>
            </section>

            <section className="py-12 bg-white">
                <PublicHelpCenter />
            </section>

            <section className="py-12 bg-slate-50/60 border-t border-slate-100">
                <div className="container mx-auto px-6 max-w-3xl">
                    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-8 space-y-6">
                        <header className="space-y-2 text-center">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                                <Mail className="w-3.5 h-3.5" />
                                Contacto directo
                            </div>
                            <h2 className="text-2xl font-extrabold text-slate-800 tracking-tight">
                                ¿Necesitas apoyo personalizado?
                            </h2>
                            <p className="text-sm text-slate-500">
                                Cuéntanos tu caso. Recibirás respuesta al correo que indiques; no prometemos plazos automáticos.
                            </p>
                        </header>

                        {enviado ? (
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 flex items-start gap-3 text-sm text-emerald-900">
                                <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0" />
                                <div>
                                    <p className="font-bold">Tu consulta fue registrada.</p>
                                    <p className="text-emerald-900/80 mt-1">
                                        El equipo de Vinculación la revisará y te contactará al correo que indicaste.
                                    </p>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmitSupport} className="space-y-5">
                                {/* Campo trampa (KAN-44): oculto para las personas; si llega lleno, es un bot. Su nombre no se
                                    parece a nada que llene el autollenado del navegador (revisión) */}
                                <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
                                    <label htmlFor="campo_extra_x">No llenes este campo</label>
                                    <input id="campo_extra_x" name="campo_extra_x" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="nombre">Nombre</Label>
                                        <Input id="nombre" name="nombre" required minLength={2} maxLength={120} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="correo">Correo de contacto</Label>
                                        <Input id="correo" name="correo" type="email" required maxLength={160} />
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="tipoPersona">¿Cuál es tu perfil?</Label>
                                    <select
                                        id="tipoPersona"
                                        name="tipoPersona"
                                        required
                                        defaultValue=""
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 outline-none"
                                    >
                                        <option value="" disabled>
                                            Selecciona una opción
                                        </option>
                                        <option value="ESTUDIANTE">Soy estudiante o egresado</option>
                                        <option value="EMPRESA">Soy reclutador de una empresa</option>
                                        <option value="ADMINISTRATIVO">Personal administrativo UTCH</option>
                                        <option value="OTRO">Otro</option>
                                    </select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="mensaje">Mensaje</Label>
                                    <textarea
                                        id="mensaje"
                                        name="mensaje"
                                        required
                                        minLength={10}
                                        maxLength={1500}
                                        rows={5}
                                        placeholder="Describe brevemente tu duda o problema."
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 outline-none resize-y"
                                    />
                                </div>

                                <Button type="submit" disabled={sendingForm} className="w-full md:w-auto">
                                    {sendingForm ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Enviando…
                                        </>
                                    ) : (
                                        <>
                                            <Send className="w-4 h-4 mr-2" /> Enviar consulta
                                        </>
                                    )}
                                </Button>
                            </form>
                        )}
                    </div>
                </div>
            </section>

            <footer className="border-t border-border bg-card py-10 mt-auto">
                <div className="container mx-auto px-6 max-w-5xl flex flex-col items-center justify-center text-center gap-6 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-primary rounded flex items-center justify-center text-white font-bold text-xs italic">UT</div>
                        <span className="font-bold text-foreground">Joby</span>
                        <span>&middot; UT Chetumal</span>
                    </div>
                    <div className="flex flex-wrap justify-center gap-6">
                        <Link href="/acerca-de" className="hover:text-primary transition-colors font-semibold">Acerca de</Link>
                        <Link href="/centro-de-ayuda" className="hover:text-primary transition-colors font-semibold">Centro de ayuda</Link>
                    </div>
                    <p className="text-xs text-muted-foreground/80">
                        © 2026 Joby &middot; Universidad Tecnológica de Chetumal
                    </p>
                </div>
            </footer>
        </div>
    )
}
