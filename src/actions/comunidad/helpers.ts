import { cache } from "react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { UsuarioAutenticado } from "@/lib/auth/requireUser";
import {
    EMPRESA_VISIBLE,
    PERFIL_VISIBLE,
    SELECT_VISIBILIDAD_EMPRESA,
    SELECT_VISIBILIDAD_PERFIL,
    empresaVisible,
    perfilVisible,
} from "@/lib/cuentas/visibilidad";

/**
 * Obtiene o crea de forma perezosa el PerfilComunidad de la identidad activa (Estudiante o Empresa).
 * Respeta los valores por defecto seguros (presenciaSocialActiva: false).
 * Envuelta en React.cache para deduplicar llamadas dentro del mismo request.
 */
export const obtenerOCrearPerfilComunidad = cache(async (usuario: UsuarioAutenticado) => {
    if (usuario.estudiante) {
        let perfil = await prisma.perfilComunidad.findUnique({
            where: { estudianteId: usuario.estudiante.id }
        });
        if (!perfil) {
            perfil = await prisma.perfilComunidad.create({
                data: {
                    estudianteId: usuario.estudiante.id,
                    presenciaSocialActiva: false,
                    permitirPropuestas: false,
                    mostrarEnInternet: false,
                }
            });
        }
        return { perfil, tipo: "ESTUDIANTE" as const, entidadId: usuario.estudiante.id };
    }

    if (usuario.empresa) {
        let perfil = await prisma.perfilComunidad.findUnique({
            where: { empresaId: usuario.empresa.id }
        });
        if (!perfil) {
            perfil = await prisma.perfilComunidad.create({
                data: {
                    empresaId: usuario.empresa.id,
                    // Las empresas aprobadas tienen presencia activa por defecto para que los alumnos las descubran
                    presenciaSocialActiva: usuario.empresa.estatus_verificacion === "APROBADA",
                    permitirPropuestas: true,
                    mostrarEnInternet: true,
                }
            });
        }
        return { perfil, tipo: "EMPRESA" as const, entidadId: usuario.empresa.id };
    }

    return null;
});

/**
 * «Permitir publicar en comunidad» (app) y «Presencia Social en Joby» (web) son el mismo interruptor del estudiante,
 * `presenciaSocialActiva`. Apagado, el estudiante no publica en el muro ni en su grupo de carrera y no comenta.
 */
export const AVISO_SIN_PRESENCIA_SOCIAL = "Activa tu presencia en la comunidad desde Configuración para publicar y comentar.";

/** Si puede publicar y comentar: la empresa siempre (sus reglas son otras, RN-EMP-07); el estudiante, con el interruptor. */
export function puedePublicarEnComunidad(resuelto: { perfil: { presenciaSocialActiva: boolean }; tipo: "ESTUDIANTE" | "EMPRESA" }): boolean {
    return resuelto.tipo !== "ESTUDIANTE" || resuelto.perfil.presenciaSocialActiva;
}

/** El muro de quien recibe un aviso: la empresa tiene el suyo y `/comunidad` es del panel del estudiante. */
export function rutaMuroComunidad(esEmpresa: boolean): string {
    return esEmpresa ? "/empresa/comunidad" : "/comunidad";
}

/**
 * Verifica si existe un bloqueo bilateral activo entre dos perfiles.
 */
export async function existeBloqueoBilateral(perfilAId: number, perfilBId: number): Promise<boolean> {
    const bloqueo = await prisma.bloqueo.findFirst({
        where: {
            OR: [
                { bloqueadorPerfilId: perfilAId, bloqueadoPerfilId: perfilBId },
                { bloqueadorPerfilId: perfilBId, bloqueadoPerfilId: perfilAId },
            ]
        }
    });
    return bloqueo !== null;
}

/** RN-GEN-05: perfil que se muestra a quien mira: uno visible o el suyo propio. */
export function perfilVisiblePara(miPerfilId: number | null): Prisma.PerfilComunidadWhereInput {
    return miPerfilId ? { OR: [{ id: miPerfilId }, PERFIL_VISIBLE] } : PERFIL_VISIBLE;
}

/** RN-GEN-05: `where` de una publicación cuyo autor (estudiante o empresa) se muestra. Va dentro de un `AND`. */
export const PUBLICACION_DE_AUTOR_VISIBLE = {
    autorPerfil: PERFIL_VISIBLE,
    OR: [{ empresaId: null }, { empresa: EMPRESA_VISIBLE }],
} satisfies Prisma.PublicacionWhereInput;

/** RN-GEN-05: lo mínimo de una publicación para `autorPublicacionVisible`. */
export const SELECT_AUTOR_PUBLICACION = {
    autorPerfil: { select: SELECT_VISIBILIDAD_PERFIL },
    empresa: { select: SELECT_VISIBILIDAD_EMPRESA },
} as const satisfies Prisma.PublicacionSelect;

type PublicacionLeida = Prisma.PublicacionGetPayload<{ select: typeof SELECT_AUTOR_PUBLICACION }>;

/** RN-GEN-05: el autor de la publicación se puede mostrar a los demás. */
export function autorPublicacionVisible(publicacion: PublicacionLeida): boolean {
    if (publicacion.empresa && !empresaVisible(publicacion.empresa)) return false;
    return perfilVisible(publicacion.autorPerfil);
}
