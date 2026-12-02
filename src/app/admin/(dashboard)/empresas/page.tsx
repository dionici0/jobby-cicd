import { prisma } from "@/lib/prisma";
import Link from "next/link";
import { Eye, Search } from "lucide-react";
import AvisoFaltantesEmpresa from "@/components/admin/AvisoFaltantesEmpresa";
import { faltantesDelExpediente } from "@/lib/perfilEmpresa";
import { COLOR_ESTADO_CUENTA, ETIQUETA_ESTADO_CUENTA } from "@/lib/auth/etiquetasEstadoCuenta";
import { OBJETIVO_EMPRESA } from "@/lib/cuentas/bitacora";
import { ACCION_PERFIL_PUBLICO_EDITADO } from "@/lib/empresas/accionesBitacora";
import { DIAS_AVISO_PERFIL_EDITADO, textoPerfilEditado } from "@/lib/empresas/cambiosPerfilPublico";
import { formatearInstante } from "@/lib/fechasChetumal";
import { exigirPermisoAdmin } from "@/lib/auth/exigirPermisoAdmin";
import type { Prisma } from "@prisma/client";
import {
    PESTANAS_EMPRESAS, TAMANO_PAGINA_EMPRESAS, diasEsperando, filtroPestanaEmpresas, leerPagina, leerPestana, ordenEmpresas,
    textoEspera, type PestanaEmpresas,
} from "@/lib/empresas/listaEmpresasAdmin";
import { urlImagenEmpresa } from "@/lib/imagenes/imagenesEmpresa";

export const dynamic = "force-dynamic";

export default async function GestionEmpresasPage({
    searchParams
}: {
    searchParams: Promise<{ tab?: string; q?: string; page?: string }>;
}) {
    // La página revisa el permiso por su cuenta: el layout no basta en una navegación parcial
    await exigirPermisoAdmin("admin.empresas.revisar");
    const rawParams = await searchParams;
    // HZ-18: una pestaña desconocida muestra «Todas» en vez de romper la consulta
    const tabActual = leerPestana(rawParams?.tab);
    const searchQuery = typeof rawParams?.q === "string" ? rawParams.q.trim().slice(0, 100) : "";
    const pagina = leerPagina(rawParams?.page);

    const whereClause: Prisma.EmpresaWhereInput = {
        ...filtroPestanaEmpresas(tabActual),
        ...(searchQuery ? {
            OR: [
                { nombre_comercial: { contains: searchQuery, mode: "insensitive" } },
                { rfc: { contains: searchQuery, mode: "insensitive" } },
                { razon_social: { contains: searchQuery, mode: "insensitive" } },
            ],
        } : {}),
    };

    // HZ-18: la lista se pagina (como «Estudiantes»)
    const [empresas, total] = await Promise.all([
        prisma.empresa.findMany({
            where: whereClause,
            orderBy: ordenEmpresas(tabActual),
            skip: (pagina - 1) * TAMANO_PAGINA_EMPRESAS,
            take: TAMANO_PAGINA_EMPRESAS,
            include: { usuario: { select: { estadoCuenta: true } } },
        }),
        prisma.empresa.count({ where: whereClause }),
    ]);
    const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA_EMPRESAS));
    // DEC-092: las que editaron su perfil público en los últimos 7 días, con la fecha del último cambio
    const ahora = new Date();
    const edicionesRecientes = empresas.length === 0 ? [] : await prisma.bitacoraAdmin.groupBy({
        by: ["objetivoId"],
        where: {
            objetivoTipo: OBJETIVO_EMPRESA, objetivoId: { in: empresas.map((empresa) => empresa.id) }, accion: ACCION_PERFIL_PUBLICO_EDITADO,
            createdAt: { gte: new Date(ahora.getTime() - DIAS_AVISO_PERFIL_EDITADO * 86_400_000) },
        },
        _max: { createdAt: true },
    });
    const ultimaEdicion = new Map(edicionesRecientes.map((fila) => [fila.objetivoId, fila._max.createdAt]));
    const enlace = (cambios: { tab?: PestanaEmpresas; page?: number }) => {
        const tab = cambios.tab ?? tabActual;
        return `/admin/empresas?${new URLSearchParams({
            tab, ...(searchQuery ? { q: searchQuery } : {}), ...(cambios.page && cambios.page > 1 ? { page: String(cambios.page) } : {}),
        })}`;
    };
    // RN-ADM-10 (DEC-051): en «Pendientes» se ve desde cuándo espera cada solicitud
    const muestraEspera = tabActual === "PENDIENTE";

    return (
        <div className="p-6 lg:p-10 max-w-7xl mx-auto font-sans">
            <header className="mb-8">
                <h1 className="text-3xl font-bold tracking-tight text-gray-900 mb-2">Gestión de Empresas</h1>
                <p className="text-gray-500 text-sm">Administra y evalúa las plataformas empresariales inscritas al sistema.</p>
            </header>

            {/* Controles de Filtros */}
            {/* Las 8 pestañas no caben junto al buscador: van debajo, en varias líneas si hace falta */}
            <div className="flex flex-col bg-white p-4 rounded-2xl shadow-sm border border-gray-100 mb-6 gap-4">
                
                {/* SearchBar */}
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <form className="w-full">
                        {tabActual !== "TODAS" && <input type="hidden" name="tab" value={tabActual} />}
                        <input 
                            name="q"
                            defaultValue={searchQuery}
                            placeholder="Buscar por Nombre o RFC..."
                            className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition"
                        />
                    </form>
                </div>

                {/* Tabs */}
                <div className="flex flex-wrap w-full gap-2">
                    {PESTANAS_EMPRESAS.map((tab) => {
                        const isActivo = tabActual === tab.value;
                        return (
                            <Link 
                                key={tab.value}
                                href={enlace({ tab: tab.value })}
                                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                                    isActivo 
                                    ? 'bg-primary text-white shadow-sm shadow-primary/20' 
                                    : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'
                                }`}
                            >
                                {tab.label}
                            </Link>
                        );
                    })}
                </div>
            </div>

            {/* Tabla Principal */}
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                        <thead className="bg-gray-50 border-b border-gray-100 text-gray-500 uppercase text-[10px] font-bold tracking-wider">
                            <tr>
                                <th className="px-6 py-4 rounded-tl-3xl">Empresa</th>
                                <th className="px-6 py-4">Contacto</th>
                                <th className="px-6 py-4">RFC</th>
                                <th className="px-6 py-4">Estado</th>
                                <th className="px-6 py-4">{muestraEspera ? "Enviada" : "Fecha Act."}</th>
                                <th className="px-6 py-4 text-right rounded-tr-3xl">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {empresas.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-12 text-center text-gray-400">
                                        No se encontraron empresas con este filtro.
                                    </td>
                                </tr>
                            ) : (
                                empresas.map((empresa) => {
                                    const estadoCuenta = empresa.usuario.estadoCuenta;
                                    const editadaAt = ultimaEdicion.get(empresa.id);
                                    // HZ-133: el logo va por su dirección, no dentro del HTML
                                    const logo = urlImagenEmpresa(empresa.id, "logo", empresa.logo_url);
                                    return (
                                        <tr key={empresa.id} className="hover:bg-gray-50/50 transition-colors">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold relative overflow-hidden border border-primary/20">
                                                        {logo ? (
                                                            <img src={logo} alt="Logo" className="w-full h-full object-cover"/>
                                                        ) : (
                                                            empresa.nombre_comercial.charAt(0).toUpperCase()
                                                        )}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-gray-900 flex items-center gap-1.5">
                                                            {empresa.nombre_comercial}
                                                            <AvisoFaltantesEmpresa faltantes={faltantesDelExpediente(empresa)} />
                                                        </p>
                                                        <p className="text-xs text-gray-500 truncate w-40">{empresa.razon_social || "Sin Razón Social"}</p>
                                                        {editadaAt && (
                                                            <p className="text-xs text-sky-700 mt-0.5">
                                                                {textoPerfilEditado(editadaAt, ahora)} ·{" "}
                                                                <Link href={`/admin/empresas/${empresa.id}#historial-empresa`} className="font-semibold underline underline-offset-2">
                                                                    Ver cambios
                                                                </Link>
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <p className="font-medium text-gray-700">{empresa.nombre} {empresa.apellidoPaterno}</p>
                                                <p className="text-xs text-gray-500">{empresa.telefono_contacto || "Sin Teléfono"}</p>
                                            </td>
                                            <td className="px-6 py-4">
                                                <p className="font-medium text-gray-600 font-mono text-xs bg-gray-100 px-2 py-1 rounded w-fit">
                                                    {empresa.rfc || "NO_REGISTRADO"}
                                                </p>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                                    empresa.estatus_verificacion === "APROBADA" ? "bg-emerald-100 text-emerald-700" :
                                                    empresa.estatus_verificacion === "PENDIENTE" ? "bg-amber-100 text-amber-700" :
                                                    empresa.estatus_verificacion === "REQUIERE_CAMBIOS" ? "bg-orange-100 text-orange-700" :
                                                    empresa.estatus_verificacion === "RECHAZADA" ? "bg-red-100 text-red-700" :
                                                    empresa.estatus_verificacion === "SUSPENDIDA" ? "bg-gray-200 text-gray-700" :
                                                    "bg-gray-100 text-gray-500"
                                                }`}>
                                                    {empresa.estatus_verificacion.replace("_", " ")}
                                                </span>
                                                {/* RN-ADM-05: si la cuenta no está activa (desactivada, baja pedida o sin verificar), se dice */}
                                                {estadoCuenta !== "ACTIVA" && (
                                                    <span className={`ml-1.5 inline-flex px-2.5 py-0.5 rounded-full border text-[10px] font-bold ${COLOR_ESTADO_CUENTA[estadoCuenta]}`}>
                                                        {ETIQUETA_ESTADO_CUENTA[estadoCuenta]}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-6 py-4 text-gray-500 text-xs">
                                                {muestraEspera ? (
                                                    empresa.solicitudEnviadaAt ? (
                                                        <>
                                                            <p>{formatearInstante(empresa.solicitudEnviadaAt, "corta")}</p>
                                                            <p className="font-semibold text-amber-700">{textoEspera(diasEsperando(empresa.solicitudEnviadaAt, ahora))}</p>
                                                        </>
                                                    ) : "—"
                                                ) : formatearInstante(empresa.updatedAt, "corta")}
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                {/* Suspender y desactivar están solo en la ficha, en «Sanciones» (PM, 2026-11-29) */}
                                                <Link
                                                    href={`/admin/empresas/${empresa.id}`}
                                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-50 hover:bg-gray-100 rounded-lg text-xs font-semibold text-gray-600 transition-colors"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                    Ver ficha
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {paginas > 1 && (
                <nav className="flex items-center justify-between mt-4 text-sm text-gray-600">
                    <span>Página {Math.min(pagina, paginas)} de {paginas} · {total} empresas</span>
                    <div className="flex gap-2">
                        {pagina > 1 && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace({ page: Math.min(pagina, paginas) - 1 })}>Anterior</Link>}
                        {pagina < paginas && <Link className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50" href={enlace({ page: pagina + 1 })}>Siguiente</Link>}
                    </div>
                </nav>
            )}
        </div>
    );
}
