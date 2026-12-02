import Link from "next/link";
import { Building2 } from "lucide-react";

/** RN-EMP-14 (DEC-027): el perfil público de una empresa que no está aprobada (o con la cuenta inactiva). */
export const TITULO_EMPRESA_NO_DISPONIBLE = "Esta empresa no está disponible por ahora";

/** El aviso de la vista previa que ven la propia empresa y los admins (provisional, KAN-39). */
export const AVISO_VISTA_PREVIA_EMPRESA =
    "Vista previa: tu perfil todavía no es público. Solo tú y la escuela pueden verlo hasta que tu cuenta esté aprobada.";
export const AVISO_VISTA_PREVIA_ADMIN =
    "Vista previa de la escuela: este perfil no es público porque la empresa no está aprobada o su cuenta no está activa.";

/** Lo que ve cualquiera, salvo la propia empresa y los admins. No muestra ningún dato de la empresa. */
export default function EmpresaNoDisponible() {
    return (
        <main className="min-h-screen bg-gray-50/50 flex items-center justify-center px-4 py-16">
            <div className="bg-white max-w-xl w-full rounded-[32px] p-8 md:p-12 text-center shadow-sm border border-gray-100">
                <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-teal-50 flex items-center justify-center">
                    <Building2 className="w-8 h-8 text-teal-600" aria-hidden="true" />
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-gray-900 tracking-tight">
                    {TITULO_EMPRESA_NO_DISPONIBLE}
                </h1>
                <p className="mt-3 text-sm text-gray-600 leading-relaxed">
                    Mientras tanto, puedes explorar las vacantes de otras empresas en Joby.
                </p>
                <Link
                    href="/vacantes"
                    className="mt-8 inline-flex items-center justify-center px-6 py-3 rounded-2xl bg-gray-900 hover:bg-gray-800 text-white text-sm font-bold transition-colors"
                >
                    Ver vacantes
                </Link>
            </div>
        </main>
    );
}
