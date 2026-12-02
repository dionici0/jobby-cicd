import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { empresaEditaPerfilPublico, empresaEditable } from "@/lib/transicionesEmpresa";
import { formatearInstante } from "@/lib/fechasChetumal";
import DatosSoloLectura, { AVISO_CONTACTO_VERIFICADA } from "../DatosSoloLectura";
import FormTelefonoEmpresa from "./FormTelefonoEmpresa";
import type { Empresa } from "@prisma/client";
import { redirect } from "next/navigation";
import FormPaso2Empresa from "./FormPaso2Empresa";

export default async function Paso2EmpresaPage() {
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

    // RN-EMP-11 (DEC-017): la aprobada solo cambia el teléfono; el contacto autorizado se ve sin editar
    if (!empresaEditable(empresa.estatus_verificacion)) {
        const nombreCompleto = [empresa.nombre, empresa.apellidoPaterno, empresa.apellidoMaterno].filter(Boolean).join(" ");
        const autorizacion = empresa.contactoAutorizado
            ? `Confirmada${empresa.contactoAutorizadoAt ? ` el ${formatearInstante(empresa.contactoAutorizadoAt, "numerica")}` : ""}`
            : "Sin confirmar";
        return (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-8">
                <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Datos del Reclutador</h2>
                <DatosSoloLectura
                    titulo="Persona de contacto"
                    filas={[["Nombre", nombreCompleto], ["Cargo", empresa.cargo_contacto], ["Autorización", autorizacion]]}
                    aviso={AVISO_CONTACTO_VERIFICADA}
                    enlace={{ href: "/empresa/cuenta", texto: "Ir a «Cuenta»" }}
                />
                <FormTelefonoEmpresa telefonoInicial={empresa.telefono_contacto || ""} />
            </div>
        );
    }

    const valoresIniciales = {
        nombre: empresa.nombre || "",
        apellidoPaterno: empresa.apellidoPaterno || "",
        apellidoMaterno: empresa.apellidoMaterno || "",
        cargo_contacto: empresa.cargo_contacto || "",
        telefono_contacto: empresa.telefono_contacto || "",
        contactoAutorizado: empresa.contactoAutorizado,
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Datos del Reclutador</h2>
            <FormPaso2Empresa valoresIniciales={valoresIniciales} />
        </div>
    );
}
