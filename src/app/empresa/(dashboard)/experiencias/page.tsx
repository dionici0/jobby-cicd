import { notFound, redirect } from "next/navigation";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { obtenerSolicitudesValidacionEmpresaAction } from "@/actions/experiencias/confirmacion";
import { BandejaConfirmacionesExperiencias } from "@/components/empresa/BandejaConfirmacionesExperiencias";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("acreditaciones", {
    title: "Validación de Experiencias | Joby UTCH",
    description: "Revisión y acreditación oficial de prácticas y estadías profesionales desempeñadas por estudiantes de la UT Chetumal.",
});

export const dynamic = "force-dynamic";

export default async function EmpresaExperienciasPage() {
    // DEC-090: con las acreditaciones apagadas la bandeja no existe (RN-GEN-01)
    if (!estaEncendido("acreditaciones")) notFound();
    const usuario = await getUsuarioAutenticado();

    if (!usuario) {
        redirect("/login");
    }

    if (!usuario.empresa || usuario.empresa.estatus_verificacion !== "APROBADA") {
        redirect("/empresa/inicio");
    }

    const { pendientes, confirmadas, historial } = await obtenerSolicitudesValidacionEmpresaAction();

    return (
        <div className="py-6 px-4 max-w-7xl mx-auto">
            <BandejaConfirmacionesExperiencias
                pendientesIniciales={pendientes}
                confirmadasIniciales={confirmadas}
                historialInicial={historial}
            />
        </div>
    );
}
