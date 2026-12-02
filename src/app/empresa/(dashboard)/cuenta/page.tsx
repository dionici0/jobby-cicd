import { redirect } from "next/navigation";
import { Mail, UserCircle } from "lucide-react";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { AVISO_CORREO_EN_REVISION, cambioCorreoEnCurso } from "@/lib/empresas/cambioCorreo";
import CambioCorreoEmpresa from "./CambioCorreoEmpresa";

export const dynamic = "force-dynamic";

/** RN-EMP-16 (DEC-018): el correo de la cuenta de la empresa y su cambio con código. */
export default async function CuentaEmpresaPage() {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false });
    if (!usuario?.empresa) redirect("/login?tipo=empresa");

    const { empresa } = usuario;
    const enCurso = await cambioCorreoEnCurso(usuario.id);
    const responsable = [empresa.nombre, empresa.apellidoPaterno, empresa.apellidoMaterno].filter(Boolean).join(" ");

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-3xl mx-auto space-y-6 pb-12">
            <div>
                <h1 className="text-3xl font-bold text-gray-800 tracking-tight">Cuenta</h1>
                <p className="text-gray-500">El correo con el que entras a Joby y la persona responsable de la cuenta.</p>
            </div>

            <section className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-200 shadow-sm space-y-6">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5" /> Correo de la cuenta
                        </dt>
                        <dd className="text-sm font-semibold text-gray-800 break-all mt-1">{usuario.correo}</dd>
                        <p className="text-xs text-gray-500 mt-1">Con este correo entras a Joby y recibes los avisos de tu empresa.</p>
                    </div>
                    <div>
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
                            <UserCircle className="w-3.5 h-3.5" /> Persona responsable
                        </dt>
                        <dd className="text-sm font-semibold text-gray-800 mt-1">{responsable}</dd>
                        <p className="text-xs text-gray-500 mt-1">{empresa.cargo_contacto}</p>
                    </div>
                </dl>

                {/* RN-EMP-13 (PM, 2026-11-19): en revisión el correo lo cambia la escuela */}
                {empresa.estatus_verificacion === "PENDIENTE" ? (
                    <p className="border-t border-gray-100 pt-6 text-sm text-gray-600">{AVISO_CORREO_EN_REVISION}</p>
                ) : (
                    <CambioCorreoEmpresa
                        correoActual={usuario.correo}
                        contacto={{
                            nombre: empresa.nombre,
                            apellidoPaterno: empresa.apellidoPaterno,
                            apellidoMaterno: empresa.apellidoMaterno ?? "",
                            cargo: empresa.cargo_contacto,
                        }}
                        enCurso={enCurso ? { correoNuevo: enCurso.correoNuevo, vencido: enCurso.vencido, agotado: enCurso.agotado } : null}
                    />
                )}
            </section>
        </div>
    );
}
