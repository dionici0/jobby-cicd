import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import DashboardShell from '@/components/DashboardShell';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { calcularProgresoEstudiante } from '@/lib/perfilEstudiante';
import { obtenerEstudianteYSincronizarHito } from '@/lib/syncPerfilEstudiante';
import { TipoContrato } from '@prisma/client';
import { getUsuarioAutenticado } from '@/lib/auth/requireUser';
import { obtenerOCrearPerfilComunidad } from '@/actions/comunidad/helpers';
import { obtenerConversacionesBandejaAction } from '@/actions/chat/mensajes';
import { obtenerSolicitudesContactoAction } from '@/actions/chat/solicitudes';
import { estaEncendido } from '@/lib/interruptores';

import NotificacionesListener from '@/components/notificaciones/NotificacionesListener';
import { etiquetaContrato } from "@/lib/etiquetasVacante";

export default async function DashboardLayout({ children }: { children: React.ReactNode; }) {
    const session = await getSession();

    if (!session) {
        redirect('/login');
    }

    // P-GEN-05 / DEC-058 (PM 2026-11-24): con el chat apagado no se consulta ni se crea nada suyo al cargar (HZ-22);
    // sus acciones ya responden vacío sin tocar la base
    const chatEncendido = estaEncendido('chat');
    const funciones = { chat: chatEncendido, comunidad: estaEncendido('comunidad') };

    const [resultado, usuarioAuth, conversaciones, solicitudes] = await Promise.all([
        obtenerEstudianteYSincronizarHito(session.userId),
        getUsuarioAutenticado(),
        obtenerConversacionesBandejaAction(),
        obtenerSolicitudesContactoAction()
    ]);

    if (!resultado) {
        // HZ-72 (KAN-43): una empresa o un admin que abre una ruta del estudiante (p. ej. `/notificaciones`) va a su
        // panel, no a «Error cargando perfil»
        if (usuarioAuth?.rol === "EMPRESA") redirect('/empresa/inicio');
        if (usuarioAuth?.rol === "ADMIN") redirect('/admin');
        return <div>Error cargando perfil</div>;
    }

    const estudiante = resultado.estudiante;
    const { progreso, faltantes, faltantesAlerta } = calcularProgresoEstudiante(estudiante);

    const idiomas = estudiante.idiomas || [];
    const buscando = estudiante.tipos_contrato?.length > 0
        ? estudiante.tipos_contrato.map((t: TipoContrato) => etiquetaContrato(t)).join(', ')
        : null;

    const perfilReal = {
        estudianteId: estudiante.id,
        nombre: `${estudiante.nombre} ${estudiante.apellidoPaterno}`,
        carrera: estudiante.carrera.nombre,
        universidad: estudiante.universidad.siglas,
        ubicacion: estudiante.municipio ? `${estudiante.municipio}, ${estudiante.estado}` : null,
        progreso,
        faltantes,
        faltantesAlerta,
        perfilCompletado: !!estudiante.perfil_completado_at,
        idiomas,
        fotoUrl: estudiante.foto_perfil_url,
        buscando,
    };

    const perfilInfo = chatEncendido && usuarioAuth ? await obtenerOCrearPerfilComunidad(usuarioAuth) : null;

    const chatInicial = !chatEncendido ? undefined : {
        usuario: usuarioAuth ? {
            id: usuarioAuth.id,
            correo: usuarioAuth.correo,
            rol: usuarioAuth.rol,
            estudiante: usuarioAuth.estudiante ? {
                id: usuarioAuth.estudiante.id,
                nombre: usuarioAuth.estudiante.nombre,
                apellidoPaterno: usuarioAuth.estudiante.apellidoPaterno,
                foto_perfil_url: usuarioAuth.estudiante.foto_perfil_url
            } : null,
            empresa: usuarioAuth.empresa ? {
                id: usuarioAuth.empresa.id,
                nombre_comercial: usuarioAuth.empresa.nombre_comercial,
                logo_url: usuarioAuth.empresa.logo_url
            } : null
        } : null,
        perfilComunidad: perfilInfo?.perfil || null,
        conversaciones,
        solicitudesRecibidas: solicitudes.recibidas,
        solicitudesEnviadas: solicitudes.enviadas
    };

    return (
        <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
        >
            <DashboardShell perfil={perfilReal} chatInicial={chatInicial} funciones={funciones}>
                <NotificacionesListener />
                {children}
            </DashboardShell>
        </ThemeProvider>
    );
}
