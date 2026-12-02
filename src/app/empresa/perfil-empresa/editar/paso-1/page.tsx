import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { prisma } from "@/lib/prisma";
import { empresaEditaPerfilPublico, empresaEditable } from "@/lib/transicionesEmpresa";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import DatosSoloLectura, { AVISO_DATOS_LEGALES_VERIFICADA } from "../DatosSoloLectura";
import { redirect } from "next/navigation";
import FormPaso1Empresa from "./FormPaso1Empresa";

export default async function Paso1EmpresaPage() {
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
    if (!empresaEditaPerfilPublico(usuario.empresa.estatus_verificacion)) {
        redirect("/empresa/inicio?error=locked");
    }

    // RN-EMP-11 (DEC-017): la aprobada ve sus datos legales sin editarlos y sin la CSF
    if (!empresaEditable(usuario.empresa.estatus_verificacion)) {
        const { rfc, razon_social, estado, municipio } = usuario.empresa;
        return (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-8">
                <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Datos Legales y Ubicación</h2>
                <DatosSoloLectura
                    titulo="Datos legales"
                    filas={[["RFC", rfc], ["Razón social", razon_social], ["Estado", estado], ["Municipio", municipio]]}
                    aviso={AVISO_DATOS_LEGALES_VERIFICADA}
                />
                <div className="flex justify-end pt-4 border-t border-gray-100">
                    <Link href="/empresa/perfil-empresa/editar/paso-2" className="flex items-center bg-violet-600 text-white text-sm font-bold px-6 py-2.5 rounded-xl hover:bg-violet-700 transition-colors shadow-sm">
                        Siguiente <ChevronRight className="w-4 h-4 ml-1" />
                    </Link>
                </div>
            </div>
        );
    }

    const empresa = await prisma.empresa.findUnique({
        where: { usuarioId: usuario.id },
        include: {
            constanciaFiscal: {
                select: { archivoSubidoAt: true, resultado: true },
            },
        }
    });

    if (!empresa) redirect("/login?tipo=empresa");
    if (!empresaEditable(empresa.estatus_verificacion)) {
        redirect("/empresa/inicio?error=locked");
    }

    const valoresIniciales = {
        rfc: empresa.rfc || "",
        razon_social: empresa.razon_social || "",
        estado: empresa.estado || "",
        municipio: empresa.municipio || "",
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <h2 className="text-xl font-bold text-gray-800 border-b border-gray-100 pb-2 mb-6">Datos Legales y Ubicación</h2>
            <FormPaso1Empresa
                valoresIniciales={valoresIniciales}
                constanciaFiscal={{
                    disponible: empresa.constanciaFiscal?.resultado === "PENDIENTE" && Boolean(empresa.constanciaFiscal.archivoSubidoAt),
                    validada: empresa.constanciaFiscal?.resultado === "VALIDADA",
                    subidaAt: empresa.constanciaFiscal?.archivoSubidoAt?.toISOString() || null,
                }}
            />
        </div>
    );
}
