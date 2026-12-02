import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { empresaEditaPerfilPublico, exigePerfilPublicoCompleto } from "@/lib/transicionesEmpresa";
import type { Empresa } from "@prisma/client";
import { redirect } from "next/navigation";
import FormPaso3Empresa from "./FormPaso3Empresa";

export default async function Paso3EmpresaPage() {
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

    const empresa: Empresa = usuario.empresa;
    if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) {
        redirect("/empresa/inicio?error=locked");
    }

    const enlaces = empresa.enlaces && typeof empresa.enlaces === "object" && !Array.isArray(empresa.enlaces)
        ? empresa.enlaces
        : {};

    const valoresIniciales = {
        descripcion: empresa.descripcion || "",
        sitio_web: empresa.sitio_web || "",
        linkedin: typeof enlaces.linkedin === "string" ? enlaces.linkedin : "",
        facebook: typeof enlaces.facebook === "string" ? enlaces.facebook : "",
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Marketing y Presencia Digital</h2>
            <FormPaso3Empresa 
                valoresIniciales={valoresIniciales} 
                empresa={empresa}
                fotosActuales={empresa.fotos_empresa}
                perfilCompleto={exigePerfilPublicoCompleto(empresa.estatus_verificacion)}
            />
        </div>
    );
}
