import { prisma } from "@/lib/prisma";
import { Users, Building2, Briefcase, FileWarning, Ban, FilePen, Inbox, ShieldOff } from "lucide-react";
import Link from "next/link";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { ESTADO_CATALOGO } from "@/lib/vacantesAdmin";
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { filtroPestanaEmpresas } from "@/lib/empresas/listaEmpresasAdmin";

export default async function AdminDashboardPage() {
    const usuarioId = await exigirPermisoAdmin("admin.dashboard");
    // Consultas concurrentes para métricas
    const [
        perfilAdmin,
        empresasSinEnviar,
        empresasPendientes,
        empresasCorreccion,
        empresasActivas,
        empresasSuspendidas,
        empresasRechazadas,
        empresasDesactivadas,
        vacantesActivas,
        consultasPendientes
    ] = await Promise.all([
        prisma.admin.findUnique({ where: { usuarioId }, select: { esSuperAdmin: true } }),
        // Cuentan lo mismo que la pestaña a la que llevan: las desactivadas solo en la suya (RN-ADM-05). HZ-18 (KAN-47):
        // «Sin enviar» son las que se registraron y todavía no envían su solicitud
        prisma.empresa.count({ where: filtroPestanaEmpresas("SIN_ENVIAR") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("PENDIENTE") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("REQUIERE_CAMBIOS") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("APROBADA") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("SUSPENDIDA") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("RECHAZADA") }),
        prisma.empresa.count({ where: filtroPestanaEmpresas("DESACTIVADAS") }),
        // RN-ADM-06 (DEC-046): cuenta lo mismo que ve el estudiante en el catálogo
        prisma.vacante.count({ where: filtroVacanteVisibleParaEstudiantes() }),
        // RN-NOT-10 (DEC-056, KAN-44): las consultas del Centro de ayuda que nadie ha atendido
        prisma.consultaSoporte.count({ where: { atendidaAt: null } })
    ]);

    // RN-ADM-02 (DEC-048): «Configurar sistema» lleva a «Personal y Config», que es solo del superadmin
    const puedeConfigurar = puedeAcceder({ rol: "ADMIN", esSuperAdmin: perfilAdmin?.esSuperAdmin }, "admin.configuracion.ver");

    const stats = [
        {
            title: "Empresas Pendientes",
            value: empresasPendientes,
            description: "Requieren revisión inmediata",
            icon: Users,
            href: "/admin/empresas?tab=PENDIENTE",
            color: "text-amber-600",
            bg: "bg-amber-100/50"
        },
        {
            title: "Esperando Corrección",
            value: empresasCorreccion,
            description: "Empresas arreglando sus datos",
            icon: FileWarning,
            href: "/admin/empresas?tab=REQUIERE_CAMBIOS",
            color: "text-orange-600",
            bg: "bg-orange-100/50"
        },
        {
            title: "Empresas Activas",
            value: empresasActivas,
            description: "Plataformas activas",
            icon: Building2,
            href: "/admin/empresas?tab=APROBADA",
            color: "text-emerald-600",
            bg: "bg-emerald-100/50"
        },
        {
            title: "Cuentas Suspendidas",
            value: empresasSuspendidas,
            // HZ-54: entran y ven el motivo, pero no ven candidatos y sus vacantes están pausadas (texto provisional)
            description: "Sin candidatos y con vacantes pausadas",
            icon: Ban,
            href: "/admin/empresas?tab=SUSPENDIDA",
            color: "text-red-600",
            bg: "bg-red-100/50"
        },
        {
            title: "Cuentas Rechazadas",
            value: empresasRechazadas,
            description: "No pasaron verificación",
            icon: FileWarning,
            href: "/admin/empresas?tab=RECHAZADA",
            color: "text-gray-600",
            bg: "bg-gray-200/50"
        },
        {
            // Texto provisional
            title: "Cuentas Desactivadas",
            value: empresasDesactivadas,
            description: "Ya no entran; sus vacantes se cerraron",
            icon: ShieldOff,
            href: "/admin/empresas?tab=DESACTIVADAS",
            color: "text-rose-700",
            bg: "bg-rose-100/50"
        },
        {
            // Texto provisional (fila 22 de «Detalles por definir»)
            title: "Sin Enviar",
            value: empresasSinEnviar,
            description: "Registradas, sin enviar su solicitud",
            icon: FilePen,
            href: "/admin/empresas?tab=SIN_ENVIAR",
            color: "text-slate-600",
            bg: "bg-slate-100/50"
        },
        {
            title: "Vacantes Activas",
            value: vacantesActivas,
            description: "Las que ven hoy los estudiantes en el catálogo",
            icon: Briefcase,
            href: `/admin/vacantes?estado=${ESTADO_CATALOGO}`,
            color: "text-primary",
            bg: "bg-primary/10"
        },
        {
            // Texto provisional (KAN-44)
            title: "Consultas Pendientes",
            value: consultasPendientes,
            description: "Preguntas del Centro de ayuda sin atender",
            icon: Inbox,
            href: "/admin/consultas",
            color: "text-sky-600",
            bg: "bg-sky-100/50"
        }
    ];

    return (
        <div className="p-6 lg:p-10 max-w-7xl mx-auto font-sans">
            <header className="mb-10">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Panel Administrativo</h1>
                <p className="text-gray-500">Resumen y control de vinculación.</p>
            </header>

            {/* Grid Estadísticas */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
                {stats.map((stat, idx) => (
                    <Link href={stat.href} key={idx} className="block group">
                        <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden">
                            <div className={`absolute -right-4 -top-4 w-24 h-24 rounded-full ${stat.bg} blur-2xl group-hover:blur-xl transition-all duration-300 opacity-50`}></div>
                            
                            <div className="flex items-start justify-between relative z-10">
                                <div>
                                    <p className="text-sm font-medium text-gray-500 mb-1">{stat.title}</p>
                                    <h3 className="text-4xl font-bold text-gray-900">{stat.value}</h3>
                                </div>
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${stat.bg} ${stat.color}`}>
                                    <stat.icon className="w-6 h-6" />
                                </div>
                            </div>
                            <p className="text-xs text-gray-400 mt-4 relative z-10">{stat.description}</p>
                        </div>
                    </Link>
                ))}
            </div>

            {/* Quick Actions (Accesos Rápidos opcionales para llenar la página) */}
            <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm relative overflow-hidden">
                <div className="absolute right-0 top-0 w-1/2 h-full bg-gradient-to-l from-primary/5 to-transparent pointer-events-none"></div>
                <h2 className="text-xl font-bold text-gray-900 mb-6">Accesos Rápidos</h2>
                <div className="flex flex-wrap gap-4">
                    <Link href="/admin/empresas" className="px-6 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary/90 transition shadow-sm shadow-primary/20 flex items-center gap-2">
                        <Users className="w-5 h-5"/> Ver todas las empresas
                    </Link>
                    {puedeConfigurar && (
                        <Link href="/admin/configuracion" className="px-6 py-3 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition flex items-center gap-2">
                            <Building2 className="w-5 h-5"/> Configurar sistema
                        </Link>
                    )}
                </div>
            </div>
        </div>
    );
}
