import { Metadata } from "next";
import { obtenerReportesAdminAction } from "@/actions/comunidad/moderacion";
import ModeracionCasosClient from "@/components/admin/ModeracionCasosClient";
import { ShieldAlert } from "lucide-react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { puedeAcceder } from "@/lib/permisosAdmin";

export const metadata: Metadata = {
    title: "Panel de Moderación | Joby UTCH",
    description: "Revisión de reportes, evidencia inmutable y resoluciones de casos de la comunidad.",
};

export const dynamic = "force-dynamic";

/** DEC-096: `?reporte=` (el enlace del aviso de la campana) abre ese caso. */
export default async function ModeracionAdminPage(props: { searchParams?: Promise<{ reporte?: string }> }) {
    const session = await getSession();
    const usuario = session?.userId
        ? await prisma.user.findUnique({
              where: { id: session.userId },
              select: { rol: true, admin: { select: { esSuperAdmin: true } } },
          })
        : null;
    if (!usuario || usuario.rol !== "ADMIN" || !usuario.admin) {
        redirect("/admin");
    }
    if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.moderacion.ver")) {
        redirect("/admin");
    }

    const res = await obtenerReportesAdminAction();
    const casos = res.reportes ?? [];
    const pedido = Number((await props.searchParams)?.reporte);
    const casoInicialId = casos.some((caso) => caso.id === pedido) ? pedido : null;

    return (
        <div className="p-6 lg:p-10 space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-800 pb-4">
                <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1 rounded-full mb-1.5">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Administración y Seguridad</span>
                    </div>
                    <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
                        Moderación de la comunidad
                    </h1>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        Los reportes de estudiantes y empresas, con lo que se reportó, su autor y la medida que se tomó.
                    </p>
                </div>
            </div>

            {/* La key cambia con ?reporte=: el enlace de la campana abre su caso aunque la bandeja ya esté abierta */}
            <ModeracionCasosClient key={casoInicialId ?? "bandeja"} casos={casos} casoInicialId={casoInicialId} />
        </div>
    );
}
