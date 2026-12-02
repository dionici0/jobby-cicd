import type { EstadoCuenta, EstatusEmpresa, Prisma } from "@prisma/client";
import type { TipoAutor } from "./medidasModeracion";

/** Lo que hace falta de un perfil de comunidad para saber de quién es. */
const SELECT_PERFIL_AUTOR = {
    estudiante: {
        select: {
            id: true, nombre: true, apellidoPaterno: true,
            usuario: { select: { id: true, correo: true, estadoCuenta: true } },
        },
    },
    empresa: {
        select: {
            id: true, nombre_comercial: true, estatus_verificacion: true,
            usuario: { select: { id: true, correo: true, estadoCuenta: true } },
        },
    },
} satisfies Prisma.PerfilComunidadSelect;

/** Las relaciones del reporte que llevan a su autor, para `include` en las consultas de moderación. */
export const INCLUDE_AUTOR_REPORTE = {
    publicacion: { select: { autorPerfil: { select: SELECT_PERFIL_AUTOR }, empresa: { select: SELECT_PERFIL_AUTOR.empresa.select } } },
    comentario: { select: { autorPerfil: { select: SELECT_PERFIL_AUTOR } } },
    perfilReportado: { select: SELECT_PERFIL_AUTOR },
    testimonio: { select: { estudiante: { select: SELECT_PERFIL_AUTOR.estudiante.select } } },
    publicacionGrupo: { select: { autorPerfil: { select: SELECT_PERFIL_AUTOR } } },
} satisfies Prisma.ReporteInclude;

export type ReporteConAutor = Prisma.ReporteGetPayload<{ include: typeof INCLUDE_AUTOR_REPORTE }>;

type PerfilAutor = Prisma.PerfilComunidadGetPayload<{ select: typeof SELECT_PERFIL_AUTOR }>;
type EstudianteAutor = NonNullable<PerfilAutor["estudiante"]>;
type EmpresaAutor = NonNullable<PerfilAutor["empresa"]>;

/** El estado de la cuenta del autor, como lo necesita el admin para elegir la medida. */
export type EstadoAutor = "ACTIVA" | "SUSPENDIDA" | "DESACTIVADA" | "OTRA";

export type AutorReporte = {
    tipo: TipoAutor;
    usuarioId: number;
    correo: string;
    nombre: string;
    estudianteId: number | null;
    empresaId: number | null;
    /** Identifica al autor entre reportes, para contar los previos. */
    clave: string;
    /** Su ficha en el panel, donde el admin revierte una suspensión o una desactivación. */
    fichaAdmin: string;
    estado: EstadoAutor;
};

function estadoDe(estadoCuenta: EstadoCuenta, estatusEmpresa?: EstatusEmpresa): EstadoAutor {
    if (estadoCuenta === "DESACTIVADA") return "DESACTIVADA";
    if (estatusEmpresa === "SUSPENDIDA") return "SUSPENDIDA";
    return estadoCuenta === "ACTIVA" ? "ACTIVA" : "OTRA";
}

function deEstudiante(estudiante: EstudianteAutor): AutorReporte {
    return {
        tipo: "ESTUDIANTE",
        usuarioId: estudiante.usuario.id,
        correo: estudiante.usuario.correo,
        nombre: `${estudiante.nombre} ${estudiante.apellidoPaterno}`.trim(),
        estudianteId: estudiante.id,
        empresaId: null,
        clave: `E:${estudiante.id}`,
        fichaAdmin: `/admin/estudiantes/${estudiante.id}`,
        estado: estadoDe(estudiante.usuario.estadoCuenta),
    };
}

function deEmpresa(empresa: EmpresaAutor): AutorReporte {
    return {
        tipo: "EMPRESA",
        usuarioId: empresa.usuario.id,
        correo: empresa.usuario.correo,
        nombre: empresa.nombre_comercial,
        estudianteId: null,
        empresaId: empresa.id,
        clave: `C:${empresa.id}`,
        fichaAdmin: `/admin/empresas/${empresa.id}`,
        estado: estadoDe(empresa.usuario.estadoCuenta, empresa.estatus_verificacion),
    };
}

function dePerfil(perfil: PerfilAutor | null | undefined): AutorReporte | null {
    if (perfil?.estudiante) return deEstudiante(perfil.estudiante);
    if (perfil?.empresa) return deEmpresa(perfil.empresa);
    return null;
}

/**
 * DEC-096: de quién es lo reportado: el autor de la publicación, del comentario o de la publicación de grupo, el dueño
 * del perfil o quien escribió el testimonio. `null` si su cuenta se borró (el contenido se conserva sin autor).
 */
export function autorDelReporte(reporte: ReporteConAutor): AutorReporte | null {
    switch (reporte.tipoDestino) {
        case "PUBLICACION": {
            const publicacion = reporte.publicacion;
            // Una publicación corporativa puede no tener perfil de autor, pero sí empresa
            return dePerfil(publicacion?.autorPerfil) ?? (publicacion?.empresa ? deEmpresa(publicacion.empresa) : null);
        }
        case "COMENTARIO":
            return dePerfil(reporte.comentario?.autorPerfil);
        case "GRUPO_PUBLICACION":
            return dePerfil(reporte.publicacionGrupo?.autorPerfil);
        case "PERFIL_ESTUDIANTE":
        case "PERFIL_EMPRESA":
            return dePerfil(reporte.perfilReportado);
        case "TESTIMONIO_EMPRESA":
            return reporte.testimonio?.estudiante ? deEstudiante(reporte.testimonio.estudiante) : null;
    }
}
