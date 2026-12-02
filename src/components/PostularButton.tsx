"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, CheckCircle2, CalendarX2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import ModalPostulacion from "./ModalPostulacion";
import Link from "next/link";
import LoginModal from "./LoginModal";
import ProfileWarningModal from "./ProfileWarningModal";
import { iniciarIntencionPostularAction } from "@/actions/intentPostulacion";
import { toast } from "sonner";
import {
    AVISO_CANCELADA_CON_LA_CUENTA, AVISO_CANCELADA_FUERA_DE_GRACIA, type EstadoBotonPostular,
} from "@/lib/reglasPostulacion";

/** Botón gris desactivado: vacante que ya no recibe postulaciones o postulación cancelada. */
const CLASE_BOTON_DESACTIVADO =
    "w-full py-5 font-black rounded-[24px] text-xl flex items-center justify-center gap-3 bg-gray-50 text-gray-500 border border-gray-200 cursor-not-allowed shadow-none px-8";

interface PostularButtonProps {
    vacanteId: number;
    vacanteTitulo: string;
    empresaNombre: string;
    tieneCVPerfil: boolean;
    tipoContrato: import("@prisma/client").TipoContrato;
    /** RN-POS-03, RN-POS-04: lo que ofrece la vacante según la postulación (`estadoBotonPostular`). */
    estadoPostulacion?: EstadoBotonPostular;
    /** RN-VAC-04: abierta, de empresa aprobada y dentro de su fecha límite (`esVisibleParaEstudiantes`). */
    recibePostulaciones?: boolean;
    isLoggedIn?: boolean;
    esPerfilCompleto?: boolean;
    /** RN-POS-02: lo que le falta al perfil para postular (`faltantesParaPostular`), para el aviso. */
    faltantesPerfil?: string[];
    autoAbrirModal?: boolean;
    redirectAlLogin?: string;
}

export default function PostularButton({
    vacanteId,
    vacanteTitulo,
    empresaNombre,
    tieneCVPerfil,
    tipoContrato,
    estadoPostulacion = "PUEDE_POSTULAR",
    recibePostulaciones = true,
    isLoggedIn = true,
    esPerfilCompleto = true,
    faltantesPerfil,
    autoAbrirModal = false,
    redirectAlLogin = "",
}: PostularButtonProps) {
    const [showModal, setShowModal] = useState(false);
    const [showLoginModal, setShowLoginModal] = useState(false);
    const [showProfileWarningModal, setShowProfileWarningModal] = useState(false);
    const redirectUrl = redirectAlLogin || (typeof window !== "undefined"
        ? `${window.location.pathname}${window.location.search}`
        : "");
    const [cargandoIntent, setCargandoIntent] = useState(false);
    const router = useRouter();
    const rutaRegistro = `/registro?redirect=${encodeURIComponent(redirectUrl)}`;

    const puedePostular = estadoPostulacion === "PUEDE_POSTULAR";

    useEffect(() => {
        if (autoAbrirModal && recibePostulaciones && isLoggedIn && esPerfilCompleto && puedePostular) {
            const id = window.setTimeout(() => setShowModal(true), 0);
            return () => window.clearTimeout(id);
        }
        return;
    }, [autoAbrirModal, recibePostulaciones, isLoggedIn, esPerfilCompleto, puedePostular]);

    const handleSuccess = () => {
        window.location.reload();
    };

    const manejarInicioSesion = async () => {
        if (cargandoIntent) return;
        setCargandoIntent(true);
        const result = await iniciarIntencionPostularAction({
            vacanteId,
            redirect: redirectUrl,
        });
        setCargandoIntent(false);

        if (result?.error) {
            toast.error(result.error);
            setShowLoginModal(true);
            return;
        }
        setShowLoginModal(true);
    };

    // RN-CTA-16: "Regístrate aquí" guarda la vacante igual que "Iniciar Sesión para Postularte".
    const manejarRegistro = async (evento: React.MouseEvent<HTMLAnchorElement>) => {
        evento.preventDefault();
        if (cargandoIntent) return;
        setCargandoIntent(true);
        await iniciarIntencionPostularAction({ vacanteId, redirect: redirectUrl }).catch(() => null);
        router.push(rutaRegistro);
    };

    if (estadoPostulacion === "YA_POSTULADO") {
        return (
            <button
                disabled
                className="w-full py-5 font-black rounded-[24px] text-xl flex items-center justify-center gap-3 bg-emerald-50 text-emerald-600 border border-emerald-100 cursor-not-allowed shadow-none px-8"
            >
                <CheckCircle2 className="w-6 h-6" />
                Solicitud Enviada con Éxito
            </button>
        );
    }

    // HZ-66: una postulación cancelada no aparece como enviada. «Postulación cancelada» es provisional (KAN-54).
    if (estadoPostulacion === "CANCELADA" || estadoPostulacion === "CANCELADA_CON_LA_CUENTA") {
        return (
            <div className="w-full space-y-3">
                <button
                    type="button"
                    disabled
                    className={CLASE_BOTON_DESACTIVADO}
                >
                    <XCircle className="w-6 h-6" />
                    Postulación cancelada
                </button>
                <p className="text-center text-sm font-semibold text-gray-500">
                    {estadoPostulacion === "CANCELADA_CON_LA_CUENTA" ? AVISO_CANCELADA_CON_LA_CUENTA : AVISO_CANCELADA_FUERA_DE_GRACIA}
                </p>
            </div>
        );
    }

    if (!recibePostulaciones) {
        return (
            <button
                type="button"
                disabled
                className={CLASE_BOTON_DESACTIVADO}
            >
                <CalendarX2 className="w-6 h-6" />
                Esta vacante ya no recibe postulaciones
            </button>
        );
    }

    if (!isLoggedIn) {
        return (
            <div className="w-full space-y-4">
                <button
                    type="button"
                    onClick={manejarInicioSesion}
                    disabled={cargandoIntent}
                    className="w-full py-5 font-black rounded-[24px] text-xl transition-all shadow-xl hover:shadow-2xl flex items-center justify-center gap-3 bg-teal-600 hover:bg-teal-500 text-white shadow-teal-200/50 hover:shadow-teal-500/30 hover:-translate-y-1 px-8 cursor-pointer disabled:opacity-60"
                >
                    {cargandoIntent ? "Preparando…" : "Iniciar Sesión para Postularte"}
                    <ChevronRight className="w-6 h-6" />
                </button>
                <div className="text-center text-sm font-semibold text-gray-500">
                    ¿No tienes cuenta?{" "}
                    <Link
                        href={rutaRegistro}
                        onClick={manejarRegistro}
                        className="text-teal-600 hover:underline hover:text-teal-700 font-bold"
                    >
                        Regístrate aquí
                    </Link>
                </div>
                {showLoginModal && (
                    <LoginModal
                        onClose={() => setShowLoginModal(false)}
                        onSuccess={() => window.location.reload()}
                        redirect={redirectUrl}
                    />
                )}
            </div>
        );
    }

    if (!esPerfilCompleto) {
        return (
            <div className="w-full space-y-3">
                <button
                    type="button"
                    onClick={() => setShowProfileWarningModal(true)}
                    className="w-full py-5 font-black rounded-[24px] text-xl transition-all flex items-center justify-center gap-3 bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100/50 px-8 cursor-pointer"
                >
                    Completa tu perfil para postularte
                    <ChevronRight className="w-6 h-6" />
                </button>
                {showProfileWarningModal && (
                    <ProfileWarningModal
                        vacanteId={vacanteId}
                        faltantes={faltantesPerfil}
                        redirect={redirectUrl}
                        onClose={() => setShowProfileWarningModal(false)}
                    />
                )}
            </div>
        );
    }

    return (
        <>
            <button
                onClick={() => setShowModal(true)}
                className={cn(
                    "w-full py-5 font-black rounded-[24px] text-xl transition-all shadow-2xl flex items-center justify-center gap-3 group px-8",
                    "bg-teal-600 hover:bg-teal-500 text-white shadow-xl hover:shadow-2xl shadow-teal-200/50 hover:shadow-teal-500/30 hover:-translate-y-1"
                )}
            >
                Enviar mi Postulación ahora
                <ChevronRight className="w-6 h-6 group-hover:translate-x-2 transition-transform" />
            </button>

            {showModal && (
                <ModalPostulacion
                    vacanteId={vacanteId}
                    vacanteTitulo={vacanteTitulo}
                    empresaNombre={empresaNombre}
                    tieneCVPerfil={tieneCVPerfil}
                    tipoContrato={tipoContrato}
                    onClose={() => setShowModal(false)}
                    onSuccess={handleSuccess}
                />
            )}
        </>
    );
}
