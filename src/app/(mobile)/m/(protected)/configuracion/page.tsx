import { Metadata } from "next";
import Link from "next/link";
import {
    Globe,
    Bell,
    ShieldCheck,
    FileText,
    Lock,
    ChevronRight,
    ExternalLink,
    Construction,
} from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { redirect } from "next/navigation";
import { obtenerMiPerfilComunidadAction } from "@/actions/comunidad/perfil";
import { logoutAction } from "@/actions/auth";
import { MobileHeader } from "@/components/mobile/MobileHeader";
import { ToggleComunidad } from "@/components/mobile/ToggleComunidad";
import { BotonCerrarSesion } from "@/components/mobile/BotonCerrarSesion";
import { estaEncendido } from "@/lib/interruptores";

export const metadata: Metadata = {
    title: "Configuración",
    description: "Preferencias de la app móvil Joby Estudiantes.",
};

export const dynamic = "force-dynamic";

export default async function MobileConfiguracionPage() {
    const usuario = await getUsuarioAutenticado({
        incluirDetalles: false,
        rolesPermitidos: ["ESTUDIANTE"],
    });

    if (!usuario) {
        redirect("/m/login");
    }

    // Con la comunidad apagada (RN-GEN-01) no se crea ni se consulta su perfil, y su sección no aparece
    const comunidadDisponible = estaEncendido("comunidad");
    // RN-GEN-01: con el chat apagado sus textos no lo mencionan
    const chatDisponible = estaEncendido("chat");
    const perfilRes = comunidadDisponible ? await obtenerMiPerfilComunidadAction() : null;
    const presenciaSocialActiva = !!(perfilRes && "perfil" in perfilRes && perfilRes.perfil?.presenciaSocialActiva);

    const urlWeb =
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : process.env.VERCEL_URL
              ? `https://${process.env.VERCEL_URL}`
              : "http://localhost:3000");

    return (
        <>
            <MobileHeader title="Configuración" />
            <div className="m-page px-5 pt-4 pb-6 space-y-6">
                {/* Cuenta */}
                <Section titulo="Cuenta" icono={<Lock className="w-3.5 h-3.5" />}>
                    <div className="px-4 py-3">
                        <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                            Sesión iniciada como
                        </p>
                        <p className="text-sm font-semibold text-foreground truncate">
                            {usuario.correo}
                        </p>
                    </div>
                    <Divider />
                    <BotonCerrarSesion />
                </Section>

                {/* Comunidad */}
                {comunidadDisponible && <Section titulo="Comunidad" icono={<Globe className="w-3.5 h-3.5" />}>
                    <ToggleComunidad
                        initialValue={presenciaSocialActiva}
                    />
                    <Divider />
                    <div className="px-4 py-3 flex items-start gap-2.5 text-[11px] text-muted-foreground leading-snug">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                        <span>
                            Si desactivas esta opción no podrás crear
                            publicaciones nuevas ni comentar, pero seguirás
                            pudiendo leer el contenido de la comunidad.
                        </span>
                    </div>
                </Section>}

                {/* Notificaciones */}
                <Section titulo="Notificaciones" icono={<Bell className="w-3.5 h-3.5" />}>
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">
                                Notificaciones push
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                {chatDisponible ? "Recibe avisos cuando te escriban al chat." : "Avisos en tu teléfono aunque la app esté cerrada."}
                            </p>
                        </div>
                        <TogglePushPending />
                    </div>
                    <Divider />
                    <div className="px-4 py-3 flex items-start gap-2.5 text-[11px] text-muted-foreground leading-snug">
                        <Construction className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                        <span>
                            Próximamente. Las notificaciones push se activarán en
                            una próxima actualización. Por ahora las alertas
                            aparecen dentro de la app al abrirla.
                        </span>
                    </div>
                </Section>

                {/* Legal */}
                <Section titulo="Legal" icono={<FileText className="w-3.5 h-3.5" />}>
                    <Link
                        href={`${urlWeb}/terminos-y-condiciones`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="m-press m-no-tap-highlight flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors"
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">
                                Términos y Condiciones
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                                {chatDisponible ? "Incluye aviso de monitoreo de conversaciones." : "Reglas de uso de Joby."}
                            </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                    </Link>
                    <Divider />
                    <Link
                        href={`${urlWeb}/aviso-de-privacidad`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="m-press m-no-tap-highlight flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors"
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">
                                Aviso de Privacidad
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                                Cómo tratamos tus datos personales.
                            </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
                    </Link>
                </Section>

                {/* Cuenta peligrosa */}
                <Section titulo="Zona peligrosa" icono={<Lock className="w-3.5 h-3.5" />}>
                    <Link
                        href={`${urlWeb}/perfil`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="m-press m-no-tap-highlight flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors"
                    >
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-foreground">
                                Eliminar cuenta
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                                La eliminación de cuenta se gestiona desde la
                                versión web de Joby.
                            </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                    </Link>
                </Section>

                <p className="text-center text-[10px] text-muted-foreground/70 pt-2">
                    Joby Estudiantes v0.1 · UT Chetumal
                </p>
            </div>
        </>
    );
}

function Section({
    titulo,
    icono,
    children,
}: {
    titulo: string;
    icono: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <section className="space-y-2">
            <h2 className="flex items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {icono}
                {titulo}
            </h2>
            <div className="rounded-2xl border border-border bg-card overflow-hidden divide-y divide-border">
                {children}
            </div>
        </section>
    );
}

function Divider() {
    return <div className="h-px bg-border mx-4" />;
}

/**
 * Toggle push desactivado en esta fase. Se habilitará en Fase 9
 * cuando se integre @capacitor/push-notifications + Firebase Admin SDK.
 */
function TogglePushPending() {
    return (
        <span
            aria-disabled
            className="relative inline-flex h-6 w-11 items-center rounded-full bg-muted opacity-60 cursor-not-allowed"
        >
            <span className="inline-block h-5 w-5 transform rounded-full bg-background shadow translate-x-0.5 transition" />
        </span>
    );
}
