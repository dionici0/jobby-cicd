import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { opcionesDeSugerencia } from "@/lib/habilidades";

// DEC-089: las sugerencias de habilidades son el catálogo y las que ya usan perfiles y vacantes. Cada habilidad cuenta
// una vez por perfil o vacante («usos» = perfiles o vacantes distintos que la tienen); `opcionesDeSugerencia` junta las
// variantes y deja fuera las que usa uno solo.

async function consultarOpciones(): Promise<string[]> {
    const usadas = await prisma.$queryRaw<{ texto: string; usos: number }[]>`
        SELECT texto, COUNT(*)::int AS usos FROM (
            SELECT DISTINCT e.id, unnest(e.habilidades) AS texto FROM "Estudiante" e
            UNION ALL
            SELECT DISTINCT v.id, unnest(v.habilidades_req) AS texto FROM "Vacante" v
        ) AS t
        GROUP BY texto`;
    return opcionesDeSugerencia(usadas);
}

/** Recorre todos los perfiles y vacantes, así que se guarda 5 minutos: una habilidad nueva tarda eso en sugerirse. */
export const obtenerOpcionesDeSugerencia = unstable_cache(consultarOpciones, ["opciones-sugerencia-habilidades"], { revalidate: 300 });
