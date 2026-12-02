import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { puedeAcceder, type AccionAdministrativa } from "@/lib/permisosAdmin";

/**
 * Revisión propia de cada página del panel: no basta con el layout, porque una navegación del cliente
 * puede pedir solo la página. Sin sesión de admin manda al acceso de administradores; con sesión pero sin el
 * permiso, al inicio del panel. Así el Dashboard, que revisa su propio permiso, no se redirige a sí mismo (KAN-47).
 */
export async function exigirPermisoAdmin(accion: AccionAdministrativa): Promise<number> {
    const session = await getSession();
    const usuario = session?.userId
        ? await prisma.user.findUnique({
              where: { id: session.userId },
              select: { id: true, rol: true, admin: { select: { esSuperAdmin: true } } },
          })
        : null;
    if (!usuario || usuario.rol !== "ADMIN" || !usuario.admin) redirect("/admin/login");
    if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, accion)) redirect("/admin");
    return usuario.id;
}
