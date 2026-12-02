import { getUsuarioAutenticado } from "@/lib/auth/requireUser"
import { empresaEditaPerfilPublico, empresaEditable } from "@/lib/transicionesEmpresa"
import { redirect } from "next/navigation"
import StepperEdicionCliente from "./StepperEdicionCliente"
import { registraCambiosDePerfil } from "@/lib/empresas/cambiosPerfilPublico"

import Link from "next/link";
import { X } from "lucide-react";

export default async function EditarPerfilEmpresaLayout({ children }: { children: React.ReactNode }) {
    const usuario = await getUsuarioAutenticado({
        rolesPermitidos: ["EMPRESA"],
        incluirDetalles: false,
        exigirVerificado: false,
    });

    if (!usuario?.empresa) redirect("/login?tipo=empresa");
    // DEC-014: el estado se lee de estadoCuenta
    if (usuario.estadoCuenta === "PENDIENTE") {
        redirect("/verificar-correo");
    }

    // RN-EMP-11: la aprobada también entra, para su perfil público; sus datos de verificación se ven sin editar
    if (!empresaEditaPerfilPublico(usuario.empresa.estatus_verificacion)) {
        redirect("/empresa/inicio?error=locked");
    }
    const completandoPerfil = empresaEditable(usuario.empresa.estatus_verificacion);

    return (
        <div className="max-w-2xl mx-auto py-8 px-4">
            <div className="flex items-center justify-between mb-6">
                <h1 className="text-3xl font-bold text-gray-800">{completandoPerfil ? "Completa tu Perfil Empresarial" : "Editar perfil"}</h1>
                <Link 
                    href="/empresa/perfil-empresa" 
                    className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
                    title="Cerrar y volver a mi perfil"
                >
                    <X className="w-6 h-6" />
                </Link>
            </div>

            <StepperEdicionCliente />

            {/* DEC-092: desde su primera aprobación, sus cambios al perfil público quedan en el historial de la escuela */}
            {registraCambiosDePerfil(usuario.empresa) && (
                <p className="mb-4 text-sm text-gray-500">
                    Los cambios a tu perfil público quedan registrados para la escuela.
                </p>
            )}

            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-sm">
                {children}
            </div>
        </div>
    );
}
