import DashboardShellAdmin from '@/components/DashboardShellAdmin';
import { getSession } from '@/lib/session';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import CompletarPerfilAdminPage from './completar-perfil/page';
import { estaEncendido } from '@/lib/interruptores';
import { ESTATUS_EN_REVISION } from '@/lib/comunidad/medidasModeracion';

export default async function AdminLayout({ children }: { children: React.ReactNode; }) {
    const session = await getSession();

    if (!session) {
        redirect('/admin/login');
    }

    const usuarioInfo = await prisma.user.findUnique({
        where: { id: session.userId },
        include: {
            admin: true
        }
    });

    if (!usuarioInfo || usuarioInfo.rol !== "ADMIN" || !usuarioInfo.admin) {
        redirect('/inicio');
    }

    const admin = usuarioInfo.admin;
    const isProfileIncomplete = !admin.nombre || admin.nombre.trim() === "";

    if (isProfileIncomplete) {
        return (
            <div className="min-h-screen bg-slate-50 relative z-50">
                <CompletarPerfilAdminPage />
            </div>
        )
    }

    // Datos simplificados para el sidebar
    const adminData = {
        nombre: admin.nombre,
        apellido: admin.apellidoPaterno,
        esSuperAdmin: admin.esSuperAdmin
    };

    // DEC-096: «Moderación» va en el menú mientras haya algo que se pueda reportar (la comunidad o los testimonios),
    // con los reportes que esperan una decisión
    const moderacion = estaEncendido("comunidad") || estaEncendido("testimonios")
        ? { pendientes: await prisma.reporte.count({ where: { estatus: { in: [...ESTATUS_EN_REVISION] } } }) }
        : null;

    return (
        <DashboardShellAdmin admin={adminData} moderacion={moderacion}>
            {children}
        </DashboardShellAdmin>
    );
}
