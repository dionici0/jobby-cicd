import type { Prisma } from "@prisma/client";
import { z } from "zod";

export type EstudianteParaSnapshot = Prisma.EstudianteGetPayload<{
    include: {
        universidad: true;
        carrera: true;
        experiencias: true;
        experienciasAcreditadas: true;
        proyectos: true;
        educacion_extra: true;
    };
}>;

export type VacanteParaSnapshot = Prisma.VacanteGetPayload<{ include: { empresa: true } }>;

// El productor V1 solo persistia estos tres campos, sin version ni identidad.
const snapshotPerfilV1Schema = z.strictObject({
    bio: z.string().nullable(),
    habilidades: z.array(z.string()),
    idiomas: z.array(z.string()),
});

const fechaPersistidaSchema = z.iso.datetime({ offset: true });

const snapshotPerfilV2Schema = z.object({
    version: z.literal(2),
    fechaCaptura: fechaPersistidaSchema,
    identidad: z.object({
        nombre: z.string(),
        apellidoPaterno: z.string(),
        apellidoMaterno: z.string().nullable(),
        matricula: z.string(),
        foto_perfil_url: z.string().nullable(),
        estado: z.string().nullable(),
        municipio: z.string().nullable(),
        reubicacion: z.string(),
        tipos_contrato: z.array(z.string()),
        universidad: z.string(),
        universidadSiglas: z.string(),
        carrera: z.string(),
    }),
    ...snapshotPerfilV1Schema.shape,
    experiencias: z.array(z.object({
        id: z.number().int(),
        puesto: z.string(),
        empresa: z.string(),
        logros: z.array(z.string()),
        fechaInicio: fechaPersistidaSchema,
        fechaFin: fechaPersistidaSchema.nullable(),
    })),
    proyectos: z.array(z.object({
        id: z.number().int(),
        nombre: z.string(),
        url_enlace: z.string().nullable(),
        puntos_clave: z.array(z.string()),
        fechaInicio: fechaPersistidaSchema,
        fechaFin: fechaPersistidaSchema.nullable(),
    })),
    educacion_extra: z.array(z.object({
        id: z.number().int(),
        titulo: z.string(),
        institucion: z.string(),
        año: z.number().int().nullable(),
    })),
    enlaces: z.json(),
    seccionesCompartidas: z.object({
        compartir_experiencia: z.boolean(),
        compartir_proyectos: z.boolean(),
        compartir_habilidades: z.boolean(),
        compartir_idiomas: z.boolean(),
        compartir_educacion: z.boolean(),
    }),
});

const snapshotVacanteV2Schema = z.object({
    titulo: z.string(),
    descripcion: z.string(),
    tipo_contrato: z.string(),
    modalidad: z.string(),
    estado: z.string().nullable(),
    municipio: z.string().nullable(),
    horario: z.string().nullable(),
    sueldo_min: z.number().nullable(),
    sueldo_max: z.number().nullable(),
    empresaNombre: z.string(),
    empresaLogo: z.string().nullable(),
});

export type SnapshotPerfilV1 = z.infer<typeof snapshotPerfilV1Schema>;
export type SnapshotPerfilV2 = z.infer<typeof snapshotPerfilV2Schema>;
export type SnapshotVacanteV2 = z.infer<typeof snapshotVacanteV2Schema>;

const snapshotPerfilSchema = z.union([snapshotPerfilV2Schema, snapshotPerfilV1Schema]);

export function leerSnapshotPerfil(valor: unknown): SnapshotPerfilV1 | SnapshotPerfilV2 | null {
    const resultado = snapshotPerfilSchema.safeParse(valor);
    return resultado.success ? resultado.data : null;
}

/** Lo que la lista de candidatos muestra de la copia del perfil (RN-POS-05): sin el resto de la copia ni el CV. */
export interface ResumenCandidato {
    /** Nombre guardado en la copia; `null` si la copia no lo trae (V1 o vacía). */
    nombre: string | null;
    bio: string | null;
    habilidades: string[];
}

export function resumenCandidato(perfilSnapshot: unknown): ResumenCandidato {
    const snap = leerSnapshotPerfil(perfilSnapshot);
    const identidad = snap && "version" in snap ? snap.identidad : null;
    return {
        nombre: identidad ? `${identidad.nombre} ${identidad.apellidoPaterno}` : null,
        bio: snap?.bio || null,
        habilidades: snap?.habilidades ?? [],
    };
}

export function leerSnapshotVacante(valor: unknown): SnapshotVacanteV2 | null {
    const resultado = snapshotVacanteV2Schema.safeParse(valor);
    return resultado.success ? resultado.data : null;
}

export function construirSnapshotPerfil(estudiante: EstudianteParaSnapshot): SnapshotPerfilV2 {
    const experienciasFuente = estudiante.experienciasAcreditadas.length > 0
        ? estudiante.experienciasAcreditadas
        : estudiante.experiencias;

    const experienciasNormalizadas = experienciasFuente.map((exp) => ({
        id: exp.id,
        puesto: "puestoFuncion" in exp ? exp.puestoFuncion : exp.puesto,
        empresa: "empresaNombreExterno" in exp ? exp.empresaNombreExterno ?? "" : exp.empresa,
        logros: "puestoFuncion" in exp
            ? [
                exp.aportacionLogro ?? "",
                ...(exp.actividades ?? "").split("\n").map((linea) => linea.replace(/^•\s*/, "").trim()),
            ].filter((logro) => logro.length > 0)
            : [...exp.logros],
        fechaInicio: exp.fechaInicio.toISOString(),
        fechaFin: exp.fechaFin?.toISOString() ?? null,
    }));

    return {
        version: 2,
        fechaCaptura: new Date().toISOString(),
        identidad: {
            nombre: estudiante.nombre,
            apellidoPaterno: estudiante.apellidoPaterno,
            apellidoMaterno: estudiante.apellidoMaterno,
            matricula: estudiante.matricula,
            foto_perfil_url: estudiante.foto_perfil_url,
            estado: estudiante.estado,
            municipio: estudiante.municipio,
            reubicacion: estudiante.reubicacion,
            tipos_contrato: [...estudiante.tipos_contrato],
            universidad: estudiante.universidad.nombre,
            universidadSiglas: estudiante.universidad.siglas,
            carrera: estudiante.carrera.nombre,
        },
        bio: estudiante.bio,
        habilidades: [...estudiante.habilidades],
        idiomas: [...estudiante.idiomas],
        experiencias: experienciasNormalizadas,
        proyectos: estudiante.proyectos.map((proy) => ({
            id: proy.id,
            nombre: proy.nombre,
            url_enlace: proy.url_enlace,
            puntos_clave: [...proy.puntos_clave],
            fechaInicio: proy.fechaInicio.toISOString(),
            fechaFin: proy.fechaFin?.toISOString() ?? null,
        })),
        educacion_extra: estudiante.educacion_extra.map((edu) => ({
            id: edu.id,
            titulo: edu.titulo,
            institucion: edu.institucion,
            año: edu.año,
        })),
        enlaces: z.json().parse(estudiante.enlaces),
        seccionesCompartidas: {
            compartir_experiencia: estudiante.compartir_experiencia,
            compartir_proyectos: estudiante.compartir_proyectos,
            compartir_habilidades: estudiante.compartir_habilidades,
            compartir_idiomas: estudiante.compartir_idiomas,
            compartir_educacion: estudiante.compartir_educacion,
        },
    };
}

export function construirSnapshotVacante(vacante: VacanteParaSnapshot): SnapshotVacanteV2 {
    return {
        titulo: vacante.titulo,
        descripcion: vacante.descripcion,
        tipo_contrato: vacante.tipo_contrato,
        modalidad: vacante.modalidad,
        estado: vacante.estado,
        municipio: vacante.municipio,
        horario: vacante.horario,
        sueldo_min: vacante.sueldo_min,
        sueldo_max: vacante.sueldo_max,
        empresaNombre: vacante.empresa.nombre_comercial,
        empresaLogo: vacante.empresa.logo_url,
    };
}
