"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import SeccionDatosPersonales from "./SeccionDatosPersonales";
import SeccionSeguridad from "./SeccionSeguridad";
import SeccionSmartwatch from "./SeccionSmartwatch";
import SeccionSuspension from "./SeccionSuspension";

interface FormConfiguracionProps {
    estudiante: {
        nombre: string;
        apellidoPaterno: string;
        apellidoMaterno: string | null;
        matricula: string;
        carreraId: number;
        nombre_modificado_at: Date | string | null;
        cambio_carrera_usado: boolean;
        periodo_academico: number | null;
        estatus_academico: "ACTIVO" | "EGRESADO";
    };
    carreras: {
        id: number;
        nombre: string;
    }[];
    /** Interruptor del reloj (RN-GEN-01), leído en el servidor. */
    relojDisponible: boolean;
    relojVinculado?: boolean;
}

export default function FormConfiguracion({ estudiante, carreras, relojDisponible, relojVinculado = false }: FormConfiguracionProps) {
    // Acordeón: solo una sección abierta a la vez.
    const [openSection, setOpenSection] = useState<"profile" | "security" | "smartwatch" | "settings" | "">("");

    const toggle = (seccion: "profile" | "security" | "smartwatch" | "settings") =>
        setOpenSection(openSection === seccion ? "" : seccion);

    return (
        <div className="max-w-3xl mx-auto space-y-8">
            {/* Botón Volver */}
            <div>
                <Link
                    href="/perfil"
                    className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                >
                    <ArrowLeft className="w-4 h-4 mr-1" />
                    Volver a mi perfil
                </Link>
            </div>

            {/* Encabezado */}
            <div>
                <h1 className="text-3xl font-bold text-foreground tracking-tight">Configuración de la Cuenta</h1>
                <p className="text-muted-foreground mt-1">Gestiona tu identidad, datos escolares y contraseña.</p>
            </div>

            {/* Acordeón de Secciones */}
            <div className="space-y-4">
                {/* Sección 1: Datos Personales y Academia */}
                <SeccionDatosPersonales
                    isOpen={openSection === "profile"}
                    onToggle={() => toggle("profile")}
                    estudiante={estudiante}
                    carreras={carreras}
                />

                {/* Sección 2: Seguridad (Contraseña) */}
                <SeccionSeguridad
                    isOpen={openSection === "security"}
                    onToggle={() => toggle("security")}
                />

                {/* Sección 3: Reloj Inteligente (congelado con su interruptor, DEC-058) */}
                {relojDisponible && (
                    <SeccionSmartwatch
                        isOpen={openSection === "smartwatch"}
                        onToggle={() => toggle("smartwatch")}
                        relojVinculado={relojVinculado}
                    />
                )}

                {/* Sección 4: Ajustes (Suspender Cuenta) */}
                <SeccionSuspension
                    isOpen={openSection === "settings"}
                    onToggle={() => toggle("settings")}
                />
            </div>
        </div>
    );
}
