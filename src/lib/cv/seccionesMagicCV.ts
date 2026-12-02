import { prisma } from "@/lib/prisma";

// HZ-121: el Magic CV manda los proyectos y la educación que el estudiante editó, con sus ids. Esos ids vienen del
// navegador, así que solo se cambian las filas de quien tiene la sesión: con el id de otro estudiante (`updateMany`
// filtrado por `estudianteId`) no se cambia nada. Las experiencias ya no se escriben aquí: sus retoques van al borrador
// del CV (HZ-124, `experienciasMagicCV.ts`).

export type SeccionesMagicCV = { proyectos?: unknown; educacion_extra?: unknown };

type Fila = Record<string, unknown>;

function filas(valor: unknown): Fila[] {
    return Array.isArray(valor) ? valor.filter((f): f is Fila => !!f && typeof f === "object") : [];
}

function entero(valor: unknown): number | null {
    const n = typeof valor === "number" ? valor : Number.parseInt(String(valor ?? ""), 10);
    return Number.isInteger(n) ? n : null;
}

function idValido(valor: unknown): number | null {
    const id = entero(valor);
    return id !== null && id > 0 ? id : null;
}

const texto = (valor: unknown) => (typeof valor === "string" ? valor : undefined);
const lista = (valor: unknown) =>
    Array.isArray(valor) && valor.every((v) => typeof v === "string") ? (valor as string[]) : undefined;

async function intentar(seccion: string, id: number, cambio: () => Promise<unknown>) {
    try {
        await cambio();
    } catch (e) {
        console.error(`Magic CV: no se pudo actualizar ${seccion}`, id, e);
    }
}

/** Actualiza los proyectos y la educación del Magic CV que pertenecen al estudiante; ignora los demás. */
export async function actualizarSeccionesPropias(estudianteId: number, datos: SeccionesMagicCV): Promise<void> {
    for (const proyecto of filas(datos.proyectos)) {
        const id = idValido(proyecto.id);
        if (!id) continue;
        await intentar("el proyecto", id, () => prisma.proyecto.updateMany({
            where: { id, estudianteId },
            data: { nombre: texto(proyecto.nombre), puntos_clave: lista(proyecto.puntos_clave) },
        }));
    }

    for (const edu of filas(datos.educacion_extra)) {
        const id = idValido(edu.id);
        if (!id) continue;
        await intentar("la educación", id, () => prisma.educacionExtra.updateMany({
            where: { id, estudianteId },
            // Como antes: sin año (o con uno que no es número), queda vacío
            data: { titulo: texto(edu.titulo), institucion: texto(edu.institucion), año: edu.año ? entero(edu.año) : null },
        }));
    }
}
