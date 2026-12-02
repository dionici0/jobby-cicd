import { cache } from "react";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import type { Prisma, RolUsuario } from "@prisma/client";
import { cuentaUtilizable } from "@/lib/auth/estadoCuenta";

const seleccionBasica = {
    id: true,
    correo: true,
    rol: true,
    estadoCuenta: true,
    verifiedAt: true,
    deletedAt: true,
    estudiante: true,
    empresa: true,
    admin: true,
} satisfies Prisma.UserSelect;

const seleccionDetallada = {
    ...seleccionBasica,
    estudiante: {
        include: {
            universidad: true,
            carrera: true,
            experiencias: { orderBy: { fechaInicio: "desc" } },
            experienciasAcreditadas: {
                where: { postulacionId: null },
                orderBy: { fechaInicio: "desc" },
            },
            proyectos: { orderBy: { fechaInicio: "desc" } },
            educacion_extra: { orderBy: { año: "desc" } },
        },
    },
} satisfies Prisma.UserSelect;

export type UsuarioAutenticado = Prisma.UserGetPayload<{ select: typeof seleccionBasica }>;
export type UsuarioAutenticadoDetallado = Prisma.UserGetPayload<{ select: typeof seleccionDetallada }>;

interface OpcionesUsuarioAutenticado {
    rolesPermitidos?: RolUsuario[];
    exigirVerificado?: boolean;
    incluirDetalles?: boolean;
}

async function obtenerUsuarioAutenticado(
    opciones: OpcionesUsuarioAutenticado & { incluirDetalles: false },
): Promise<UsuarioAutenticado | null>;
async function obtenerUsuarioAutenticado(
    opciones?: OpcionesUsuarioAutenticado & { incluirDetalles?: true },
): Promise<UsuarioAutenticadoDetallado | null>;
async function obtenerUsuarioAutenticado(
    opciones: OpcionesUsuarioAutenticado,
): Promise<UsuarioAutenticado | UsuarioAutenticadoDetallado | null>;
async function obtenerUsuarioAutenticado(
    opciones?: OpcionesUsuarioAutenticado,
): Promise<UsuarioAutenticado | UsuarioAutenticadoDetallado | null> {
    const session = await getSession();
    if (!session?.userId) return null;

    const incluirDetalles = opciones?.incluirDetalles ?? true;

    const usuario = incluirDetalles ? await prisma.user.findUnique({
        where: { id: session.userId },
        select: seleccionDetallada,
    }) : await prisma.user.findUnique({
        where: { id: session.userId },
        select: seleccionBasica,
    });

    if (!usuario) return null;

    // DEC-014: activa, o pendiente si la pantalla no exige el correo verificado (por defecto sí). Una cuenta
    // desactivada o con la baja solicitada no pasa (RN-CTA-10, RN-CTA-19).
    if (!cuentaUtilizable(usuario.estadoCuenta, opciones?.exigirVerificado ?? true)) {
        return null;
    }

    // Comprobar roles permitidos
    if (opciones?.rolesPermitidos && !opciones.rolesPermitidos.includes(usuario.rol)) {
        return null;
    }

    return usuario;
}

// Cache solo por request; no conserva permisos entre peticiones.
export const getUsuarioAutenticado = cache(obtenerUsuarioAutenticado);
