import Link from "next/link";
import { Lock } from "lucide-react";

// RN-EMP-11 (DEC-017): la empresa aprobada ve sus datos de verificación, pero no los edita. Textos provisionales
// (fila 13 de «Detalles por definir»).
export const AVISO_DATOS_LEGALES_VERIFICADA =
    "Tu empresa ya está verificada. Para cambiar la razón social, el RFC, el estado o el municipio, comunícate con Vinculación de la UT Chetumal.";
export const AVISO_CONTACTO_VERIFICADA =
    "Tu empresa ya está verificada, así que estos datos no se editan aquí. Si cambió la persona responsable de la cuenta, cambia el correo en «Cuenta»: ahí la persona nueva escribe su nombre y su cargo.";

export default function DatosSoloLectura({ titulo, filas, aviso, enlace }: {
    titulo: string;
    filas: ReadonlyArray<readonly [string, string | null | undefined]>;
    aviso: string;
    enlace?: { href: string; texto: string };
}) {
    return (
        <section className="bg-gray-50 p-5 rounded-2xl border border-gray-100 space-y-5" aria-label={titulo}>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <Lock className="w-4 h-4 text-gray-500" /> {titulo}
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filas.map(([etiqueta, valor]) => (
                    <div key={etiqueta}>
                        <dt className="text-[11px] font-bold uppercase tracking-wide text-gray-400">{etiqueta}</dt>
                        <dd className="text-sm font-medium text-gray-800 break-words">{valor || "—"}</dd>
                    </div>
                ))}
            </dl>
            <p className="text-sm text-gray-600 rounded-xl bg-white border border-gray-200 p-3">
                {aviso}
                {enlace && (
                    <>
                        {" "}
                        <Link href={enlace.href} className="font-semibold text-violet-700 hover:underline">{enlace.texto}</Link>
                    </>
                )}
            </p>
        </section>
    );
}
