import { Metadata } from "next";
import Link from "next/link";
import {
    GraduationCap,
    Mail,
    Hash,
    Building2,
    Edit3,
    ExternalLink,
    User as UserIcon,
} from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { redirect } from "next/navigation";
import { MobileHeader } from "@/components/mobile/MobileHeader";

export const metadata: Metadata = {
    title: "Mi perfil",
    description: "Tu información académica en Joby Estudiantes.",
};

export const dynamic = "force-dynamic";

function initials(nombre?: string, apellido?: string) {
    const a = (nombre?.[0] ?? "").toUpperCase();
    const b = (apellido?.[0] ?? "").toUpperCase();
    return `${a}${b}`.trim() || "U";
}

export default async function MobilePerfilPage() {
    const usuario = await getUsuarioAutenticado({
        incluirDetalles: true,
        rolesPermitidos: ["ESTUDIANTE"],
    });

    if (!usuario?.estudiante) {
        redirect("/m/login");
    }

    const e = usuario.estudiante;
    const nombreCompleto = `${e.nombre} ${e.apellidoPaterno}${
        e.apellidoMaterno ? ` ${e.apellidoMaterno}` : ""
    }`.trim();

    const urlWeb =
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : process.env.VERCEL_URL
              ? `https://${process.env.VERCEL_URL}`
              : "http://localhost:3000");

    return (
        <>
            <MobileHeader title="Mi perfil" />
            <div className="m-page px-5 pt-4 space-y-5">
                {/* Tarjeta de identidad */}
                <section
                    aria-label="Identidad"
                    className="rounded-3xl border border-border bg-card p-5 shadow-sm flex items-center gap-4"
                >
                    <div
                        className="w-20 h-20 rounded-2xl bg-primary/10 text-primary font-extrabold text-xl flex items-center justify-center shrink-0 overflow-hidden border-2 border-primary/20"
                        aria-hidden={e.foto_perfil_url ? "true" : undefined}
                    >
                        {e.foto_perfil_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={e.foto_perfil_url}
                                alt={`Foto de ${nombreCompleto}`}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span>{initials(e.nombre, e.apellidoPaterno)}</span>
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <h2 className="text-base font-extrabold text-foreground truncate">
                            {nombreCompleto}
                        </h2>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1 truncate">
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{usuario.correo}</span>
                        </p>
                        {e.estatus_academico && (
                            <span className="inline-flex items-center gap-1 mt-2 px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground text-[10px] font-bold uppercase tracking-wider">
                                <GraduationCap className="w-3 h-3" />
                                {e.estatus_academico}
                            </span>
                        )}
                    </div>
                </section>

                {/* Datos académicos */}
                <section
                    aria-label="Datos académicos"
                    className="rounded-3xl border border-border bg-card divide-y divide-border overflow-hidden"
                >
                    <DataRow
                        icon={<Hash className="w-4 h-4" />}
                        label="Matrícula"
                        value={e.matricula}
                    />
                    <DataRow
                        icon={<GraduationCap className="w-4 h-4" />}
                        label="Carrera"
                        value={e.carrera?.nombre ?? "—"}
                    />
                    <DataRow
                        icon={<Building2 className="w-4 h-4" />}
                        label="Universidad"
                        value={
                            e.universidad
                                ? `${e.universidad.nombre} (${e.universidad.siglas})`
                                : "—"
                        }
                    />
                    <DataRow
                        icon={<UserIcon className="w-4 h-4" />}
                        label="Periodo académico"
                        value={
                            e.periodo_academico
                                ? `${e.periodo_academico}° cuatrimestre`
                                : "No asignado"
                        }
                    />
                </section>

                {/* CTA edición completa */}
                <section
                    aria-label="Edición completa"
                    className="rounded-3xl border border-dashed border-primary/40 bg-primary/5 p-4 space-y-3"
                >
                    <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                            <Edit3 className="w-4 h-4" />
                        </div>
                        <div className="flex-1">
                            <p className="text-xs font-bold text-foreground leading-tight">
                                Editar perfil completo
                            </p>
                            <p className="text-[11px] text-muted-foreground leading-snug mt-0.5">
                                CV, experiencias, proyectos, habilidades e idiomas
                                se gestionan en la versión web de Joby.
                            </p>
                        </div>
                    </div>
                    <Link
                        href={`${urlWeb}/perfil/editar/paso-1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="m-press m-no-tap-highlight flex items-center justify-center gap-1.5 w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold transition-colors shadow-sm"
                    >
                        <span>Abrir edición completa</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                </section>
            </div>
        </>
    );
}

function DataRow({
    icon,
    label,
    value,
}: {
    icon: React.ReactNode;
    label: string;
    value: string;
}) {
    return (
        <div className="flex items-center gap-3 px-4 py-3">
            <div className="w-8 h-8 rounded-xl bg-secondary text-secondary-foreground flex items-center justify-center shrink-0">
                {icon}
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground">
                    {label}
                </p>
                <p className="text-sm font-semibold text-foreground truncate">
                    {value}
                </p>
            </div>
        </div>
    );
}
