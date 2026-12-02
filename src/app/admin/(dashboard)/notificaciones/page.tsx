import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { leerNotificaciones } from "@/lib/notificaciones/listaNotificaciones";
import PaginaNotificaciones from "@/components/notificaciones/PaginaNotificaciones";

export const metadata: Metadata = { title: "Notificaciones | Admin Joby" };
export const dynamic = "force-dynamic";

/** RN-NOT-08 (KAN-43): «Ver todas las notificaciones» del admin. El layout ya revisó que sea un admin. */
export default async function NotificacionesAdminPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
    const session = await getSession();
    if (!session) redirect("/admin/login");

    const { cursor } = await searchParams;
    const lista = await leerNotificaciones(session.userId, { cursor });
    return (
        <div className="p-4 md:p-8">
            <PaginaNotificaciones lista={lista} />
        </div>
    );
}
