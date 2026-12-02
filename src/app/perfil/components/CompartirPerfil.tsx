"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
    QrCode,
    Copy,
    Check,
    Download,
    ToggleLeft,
    ToggleRight,
    Loader2,
    Eye,
    EyeOff,
    Sparkles,
    Lock,
    Unlock,
    Briefcase,
    FolderGit2,
    Wrench,
    Languages,
    GraduationCap,
    FileText,
} from "lucide-react";
import { updateOpcionesCompartir } from "@/actions/perfil";
import { toast } from "sonner";
import {
    JobyButton,
    JobyBadge,
    JobySection,
} from "@/components/joby";

interface CompartirPerfilProps {
    /** RN-GEN-03 (HZ-76): el id firmado; siempre el mismo para el estudiante. */
    enlace: string;
    publicoInicial: boolean;
    compartirExperienciaInicial: boolean;
    compartirProyectosInicial: boolean;
    compartirHabilidadesInicial: boolean;
    compartirIdiomasInicial: boolean;
    compartirEducacionInicial: boolean;
    compartirCvInicial: boolean;
}

type Campo =
    | "compartir_experiencia"
    | "compartir_proyectos"
    | "compartir_habilidades"
    | "compartir_idiomas"
    | "compartir_educacion"
    | "compartir_cv";

const SECCIONES: Array<{
    campo: Campo;
    label: string;
    helper: string;
    icon: React.ReactNode;
}> = [
    {
        campo: "compartir_experiencia",
        label: "Trayectoria Laboral",
        helper: "Empleos, prácticas y voluntariado",
        icon: <Briefcase className="size-3.5" />,
    },
    {
        campo: "compartir_proyectos",
        label: "Proyectos Destacados",
        helper: "Portafolio y trabajo académico",
        icon: <FolderGit2 className="size-3.5" />,
    },
    {
        campo: "compartir_habilidades",
        label: "Habilidades Técnicas",
        helper: "Tecnologías y herramientas",
        icon: <Wrench className="size-3.5" />,
    },
    {
        campo: "compartir_idiomas",
        label: "Idiomas Registrados",
        helper: "Niveles y certificaciones",
        icon: <Languages className="size-3.5" />,
    },
    {
        campo: "compartir_educacion",
        label: "Educación Complementaria",
        helper: "Cursos, diplomados y constancias",
        icon: <GraduationCap className="size-3.5" />,
    },
    {
        // RN-GEN-03 (DEC-059): viene apagado; el CV se abre por su dirección con permiso
        campo: "compartir_cv",
        label: "Mi CV en PDF",
        helper: "Quien tenga tu enlace podrá abrirlo",
        icon: <FileText className="size-3.5" />,
    },
];

export const AVISO_SECCIONES_APAGADAS =
    "Ninguna sección se muestra hasta que la actives: elige solo lo que quieras compartir.";

export default function CompartirPerfil({
    enlace,
    publicoInicial,
    compartirExperienciaInicial,
    compartirProyectosInicial,
    compartirHabilidadesInicial,
    compartirIdiomasInicial,
    compartirEducacionInicial,
    compartirCvInicial,
}: CompartirPerfilProps) {
    const [perfilPublico, setPerfilPublico] = useState(publicoInicial);
    const [experiencia, setExperiencia] = useState(compartirExperienciaInicial);
    const [proyectos, setProyectos] = useState(compartirProyectosInicial);
    const [habilidades, setHabilidades] = useState(compartirHabilidadesInicial);
    const [idiomas, setIdiomas] = useState(compartirIdiomasInicial);
    const [educacion, setEducacion] = useState(compartirEducacionInicial);
    const [cv, setCv] = useState(compartirCvInicial);

    const [copiado, setCopiado] = useState(false);
    const [origin, setOrigin] = useState("");
    const [pendingToggles, setPendingToggles] = useState<Set<string>>(
        new Set()
    );
    const [isPendingPublico, startTransitionPublico] = useTransition();
    const [, startTransitionGeneral] = useTransition();
    const cancelledRef = useRef(false);

    useEffect(() => {
        if (typeof window !== "undefined") setOrigin(window.location.origin);
    }, []);

    useEffect(() => {
        setPerfilPublico(publicoInicial);
    }, [publicoInicial]);
    useEffect(() => {
        setExperiencia(compartirExperienciaInicial);
    }, [compartirExperienciaInicial]);
    useEffect(() => {
        setProyectos(compartirProyectosInicial);
    }, [compartirProyectosInicial]);
    useEffect(() => {
        setHabilidades(compartirHabilidadesInicial);
    }, [compartirHabilidadesInicial]);
    useEffect(() => {
        setIdiomas(compartirIdiomasInicial);
    }, [compartirIdiomasInicial]);
    useEffect(() => {
        setEducacion(compartirEducacionInicial);
    }, [compartirEducacionInicial]);
    useEffect(() => {
        setCv(compartirCvInicial);
    }, [compartirCvInicial]);

    const urlPublica = `${origin}/p/${enlace}`;
    const urlApiQr = `/api/qr?data=${encodeURIComponent(urlPublica)}`;

    const valueMap: Record<Campo, [boolean, (v: boolean) => void]> = {
        compartir_experiencia: [experiencia, setExperiencia],
        compartir_proyectos: [proyectos, setProyectos],
        compartir_habilidades: [habilidades, setHabilidades],
        compartir_idiomas: [idiomas, setIdiomas],
        compartir_educacion: [educacion, setEducacion],
        compartir_cv: [cv, setCv],
    };

    const handleTogglePublico = () => {
        const nuevoEstado = !perfilPublico;
        setPerfilPublico(nuevoEstado);
        startTransitionPublico(async () => {
            try {
                await updateOpcionesCompartir({ perfil_publico: nuevoEstado });
                if (cancelledRef.current) return;
                toast.success(
                    nuevoEstado
                        ? "Tu perfil ahora es público: cualquiera con tu enlace puede verlo."
                        : "Tu perfil ahora es privado."
                );
            } catch (error) {
                console.error(error);
                setPerfilPublico(!nuevoEstado);
                toast.error("No se pudo actualizar la privacidad.");
            }
        });
    };

    const handleToggleOption = (campo: Campo) => {
        const [valorActual, setter] = valueMap[campo];
        const nuevoValor = !valorActual;
        setter(nuevoValor);
        setPendingToggles((prev) => new Set(prev).add(campo));
        startTransitionGeneral(async () => {
            try {
                await updateOpcionesCompartir({ [campo]: nuevoValor });
                if (cancelledRef.current) return;
                toast.success("Preferencia de visibilidad actualizada.");
            } catch (error) {
                console.error(error);
                setter(!nuevoValor);
                toast.error("No se pudo actualizar la preferencia.");
            } finally {
                setPendingToggles((prev) => {
                    const next = new Set(prev);
                    next.delete(campo);
                    return next;
                });
            }
        });
    };

    const fallbackCopiar = (text: string) => {
        try {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            textarea.style.position = "fixed";
            textarea.style.top = "0";
            textarea.style.left = "0";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.focus();
            textarea.select();

            const exitoso = document.execCommand("copy");
            document.body.removeChild(textarea);

            if (exitoso) {
                setCopiado(true);
                toast.success("Enlace copiado al portapapeles");
                setTimeout(() => setCopiado(false), 2000);
            } else {
                toast.error("No se pudo copiar el enlace automáticamente.");
            }
        } catch (err) {
            console.error("Error en fallback de copia:", err);
            toast.error("No se pudo copiar el enlace.");
        }
    };

    const handleCopiarEnlace = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard
                .writeText(urlPublica)
                .then(() => {
                    setCopiado(true);
                    toast.success("Enlace copiado al portapapeles");
                    setTimeout(() => setCopiado(false), 2000);
                })
                .catch((err) => {
                    console.error("Error al usar clipboard API:", err);
                    fallbackCopiar(urlPublica);
                });
        } else {
            fallbackCopiar(urlPublica);
        }
    };

    const handleDownloadQR = async () => {
        try {
            const res = await fetch(urlApiQr);
            const blob = await res.blob();
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = blobUrl;
            link.download = `QR_MiPerfil_Joby.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(blobUrl);
            toast.success("Código QR descargado con éxito");
        } catch (error) {
            console.error("Error al descargar QR:", error);
            toast.error("Ocurrió un error al descargar el QR.");
        }
    };

    return (
        <JobySection
            icon={<QrCode className="size-5" />}
            title="Compartir mi Perfil"
            description="Crea un enlace o código QR para compartir tu perfil con quien quieras, sin que tenga que iniciar sesión. No muestra tu matrícula ni tus datos de contacto, salvo los que vengan en tu CV si decides compartirlo."
            badge={
                perfilPublico ? (
                    <JobyBadge tone="emerald" pulse>
                        <Unlock className="size-3" /> Público
                    </JobyBadge>
                ) : (
                    <JobyBadge tone="stone">
                        <Lock className="size-3" /> Privado
                    </JobyBadge>
                )
            }
            action={
                <button
                    onClick={handleTogglePublico}
                    disabled={isPendingPublico}
                    aria-label={
                        perfilPublico
                            ? "Hacer perfil privado"
                            : "Hacer perfil público"
                    }
                    className="group flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-full transition-all disabled:opacity-50"
                >
                    {isPendingPublico ? (
                        <Loader2 className="size-9 text-primary animate-spin" />
                    ) : perfilPublico ? (
                        <ToggleRight className="size-10 text-primary group-hover:scale-105 transition-transform" />
                    ) : (
                        <ToggleLeft className="size-10 text-muted-foreground group-hover:text-primary group-hover:scale-105 transition-all" />
                    )}
                </button>
            }
        >
            {/* Opciones granulares */}
            {perfilPublico && (
                <div className="space-y-2.5 mb-5 animate-in fade-in slide-in-from-top-1 duration-200">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black text-muted-foreground uppercase tracking-widest">
                            Secciones a compartir
                        </span>
                        <JobyBadge tone="violet" size="xs">
                            <Sparkles className="size-2.5" /> {SECCIONES.length} configurables
                        </JobyBadge>
                    </div>
                    {/* RN-GEN-03 (DEC-093): todas vienen apagadas; texto provisional */}
                    <p className="text-[11px] text-muted-foreground leading-snug">
                        {AVISO_SECCIONES_APAGADAS}
                    </p>

                    {SECCIONES.map((seccion) => {
                        const [valor] = valueMap[seccion.campo];
                        const cargando = pendingToggles.has(seccion.campo);
                        return (
                            <div
                                key={seccion.campo}
                                className="group flex items-center justify-between gap-3 p-3 rounded-2xl bg-muted/30 hover:bg-muted/60 border border-transparent hover:border-border transition-colors"
                            >
                                <div className="flex flex-1 items-center gap-2.5 min-w-0">
                                    <div className="w-7 h-7 rounded-lg bg-background border border-border flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/30 transition-colors shrink-0">
                                        {seccion.icon}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-foreground leading-tight">
                                            {seccion.label}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground leading-tight truncate">
                                            {seccion.helper}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => handleToggleOption(seccion.campo)}
                                    disabled={cargando}
                                    aria-label={`Alternar ${seccion.label}`}
                                    aria-pressed={valor}
                                    className="focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-full transition-all disabled:opacity-50 shrink-0"
                                >
                                    {cargando ? (
                                        <Loader2 className="size-8 text-primary animate-spin" />
                                    ) : valor ? (
                                        <ToggleRight className="size-8 text-primary hover:scale-105 transition-transform" />
                                    ) : (
                                        <ToggleLeft className="size-8 text-muted-foreground hover:text-primary hover:scale-105 transition-all" />
                                    )}
                                </button>
                            </div>
                        );
                    })}

                    {/* RN-GEN-03: el CV que genera Joby lleva el correo (HZ-103); el estudiante decide sabiéndolo */}
                    {cv && (
                        <p role="note" className="text-[11px] text-muted-foreground leading-relaxed px-1">
                            Tu CV puede incluir tu correo u otros datos de contacto: quien tenga tu enlace podrá verlos.
                        </p>
                    )}
                </div>
            )}

            {/* QR + Copy */}
            {perfilPublico ? (
                <div className="space-y-3 pt-4 border-t border-border/60 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="flex flex-col items-center justify-center p-5 border border-dashed border-primary/20 rounded-2xl bg-gradient-to-br from-primary/[0.03] to-emerald-50/30 dark:from-primary/[0.06] dark:to-emerald-950/20">
                        <div className="relative">
                            <img
                                src={urlApiQr}
                                alt="Código QR de Acceso al Perfil"
                                className="w-44 h-44 object-contain rounded-2xl border border-border bg-card shadow-soft"
                            />
                            <div className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-primary/10 pointer-events-none" />
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mt-3">
                            Escanea para ver mi perfil
                        </span>
                        <p className="text-[10px] text-muted-foreground/70 truncate max-w-full mt-1 font-mono">
                            {urlPublica || "—"}
                        </p>
                    </div>

                    {/* Por el ancho de la tarjeta (consulta de contenedor), no de la ventana: en una columna angosta van uno arriba de otro */}
                    <div className="@container">
                        <div className="grid grid-cols-1 @xs:grid-cols-2 gap-2.5">
                            <JobyButton
                                variant="outline"
                                onClick={handleCopiarEnlace}
                                leftIcon={
                                    copiado ? <Check className="size-4" /> : <Copy className="size-4" />
                                }
                            >
                                {copiado ? "¡Copiado!" : "Copiar enlace"}
                            </JobyButton>
                            <JobyButton
                                variant="primary"
                                onClick={handleDownloadQR}
                                leftIcon={<Download className="size-4" />}
                            >
                                Descargar QR
                            </JobyButton>
                        </div>
                    </div>
                </div>
            ) : (
                <div className="py-8 px-5 text-center border border-dashed border-border rounded-2xl bg-muted/20">
                    <EyeOff className="size-8 mx-auto text-muted-foreground/50 mb-2" />
                    <p className="text-xs font-bold text-foreground">
                        Tu perfil está en modo privado
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-xs mx-auto leading-relaxed">
                        Activa el interruptor de arriba para generar tu código QR
                        y tu enlace para compartir.
                    </p>
                </div>
            )}

            {!perfilPublico && (
                <div className="mt-4 flex items-center gap-2 text-[10px] text-muted-foreground">
                    <Eye className="size-3" />
                    <span>Solo tú puedes ver tu perfil mientras esté privado.</span>
                </div>
            )}
        </JobySection>
    );
}
