import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { leerNotificaciones } from "@/lib/notificaciones/listaNotificaciones";
import { contarPostulacionesSinAbrir } from "@/lib/notificaciones/postulacionesNuevas";
import PaginaNotificaciones from "@/components/notificaciones/PaginaNotificaciones";

export const metadata: Metadata = { title: "Notificaciones | Joby UTCH" };
export const dynamic = "force-dynamic";

/** RN-NOT-08 (KAN-43): «Ver todas las notificaciones» de la empresa. */
export default async function NotificacionesEmpresaPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
    const usuario = await getUsuarioAutenticado({ rolesPermitidos: ["EMPRESA"], incluirDetalles: false, exigirVerificado: false });
    if (!usuario?.empresa) redirect("/login?tipo=empresa");

    const { cursor } = await searchParams;
    const [lista, postulaciones] = await Promise.all([
        leerNotificaciones(usuario.id, { cursor }),
        // Como en la campana: solo mientras abrir el expediente la marque «Vista»; aquí, todas sus vacantes
        permisosEmpresa(usuario.empresa).avanzarCandidatos ? contarPostulacionesSinAbrir(usuario.empresa.id, new Date(), null) : null,
    ]);
    return <PaginaNotificaciones lista={lista} postulaciones={postulaciones} />;
}
