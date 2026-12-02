import DashboardShellEmpresa from '@/components/DashboardShellEmpresa';
import { getUsuarioAutenticado } from '@/lib/auth/requireUser';
import { prisma } from '@/lib/prisma';
import { redirect } from 'next/navigation';
import { calcularProgresoEmpresa } from '@/lib/perfilEmpresa';
import VigiaSesion from '@/components/VigiaSesion';
import { estaEncendido } from '@/lib/interruptores';
import { urlImagenEmpresa } from '@/lib/imagenes/imagenesEmpresa';

export default async function EmpresaLayout({ children }: { children: React.ReactNode; }) {
    const usuario = await getUsuarioAutenticado({
        rolesPermitidos: ["EMPRESA"],
        incluirDetalles: false,
        exigirVerificado: false,
    });

    if (!usuario?.empresa) {
        redirect('/login?tipo=empresa');
    }

    // DEC-014: el estado se lee de estadoCuenta
    if (usuario.estadoCuenta === "PENDIENTE") {
        redirect("/verificar-correo");
    }

    const empresa = await prisma.empresa.findUnique({
        where: { usuarioId: usuario.id },
        include: {
            constanciaFiscal: {
                select: { archivoSubidoAt: true, resultado: true },
            },
        }
    });

    if (!empresa) {
        redirect('/login?tipo=empresa');
    }

    const constanciaFiscalLista =
        empresa.constanciaFiscal?.resultado === "VALIDADA" ||
        (empresa.constanciaFiscal?.resultado === "PENDIENTE" && Boolean(empresa.constanciaFiscal.archivoSubidoAt));
    const { progreso, faltantes, faltantesAlerta } = calcularProgresoEmpresa({ ...empresa, constanciaFiscalLista });

    const perfilReal = {
        nombre_comercial: empresa.nombre_comercial,
        nombre_contacto: `${empresa.nombre} ${empresa.apellidoPaterno}`,
        cargo_contacto: empresa.cargo_contacto,
        ubicacion: empresa.municipio ? `${empresa.municipio}, ${empresa.estado}` : null,
        progreso,
        faltantes,
        faltantesAlerta,
        // HZ-133: el logo va por su dirección, no dentro del HTML de cada página del panel
        logoUrl: urlImagenEmpresa(empresa.id, "logo", empresa.logo_url),
        estatus: empresa.estatus_verificacion,
    };

    return (
        // P-GEN-05 / DEC-058 (PM 2026-11-24): apagados, «Comunidad» y «Mensajes» no aparecen
        <DashboardShellEmpresa perfil={perfilReal} funciones={{ chat: estaEncendido('chat'), comunidad: estaEncendido('comunidad'), acreditaciones: estaEncendido('acreditaciones') }}>
            {/* RN-CTA-10: si la escuela desactiva la cuenta con el panel abierto, lo lleva al login */}
            <VigiaSesion rutaLogin="/login?tipo=empresa" />
            {children}
        </DashboardShellEmpresa>
    );
}
