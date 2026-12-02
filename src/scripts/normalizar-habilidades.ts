import { PrismaClient } from "@prisma/client";
import { normalizarListaHabilidades } from "../lib/habilidades";
import { separarHabilidadesEIdiomas } from "../lib/habilidadesVacante";

// DEC-089: deja las habilidades ya guardadas de perfiles y vacantes con la misma normalización que se usa al guardar
// (forma del catálogo, sin repetidas y hasta 15). Las copias de postulaciones ya enviadas no se tocan: son la foto de
// lo que vio la empresa (RN-POS-05).
// Uso: `npm run datos:normalizar-habilidades` muestra qué cambiaría; con `-- --aplicar`, lo guarda. Lee DATABASE_URL.

const aplicar = process.argv.includes("--aplicar");
const prisma = new PrismaClient();

const igual = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);

async function main() {
    let cambios = 0;
    const estudiantes = await prisma.estudiante.findMany({ select: { id: true, habilidades: true } });
    for (const { id, habilidades } of estudiantes) {
        const normalizadas = normalizarListaHabilidades(habilidades);
        if (igual(habilidades, normalizadas)) continue;
        cambios++;
        console.log(`Estudiante ${id}: ${habilidades.join(", ")}  →  ${normalizadas.join(", ")}`);
        if (aplicar) await prisma.estudiante.update({ where: { id }, data: { habilidades: normalizadas } });
    }
    const vacantes = await prisma.vacante.findMany({ select: { id: true, habilidades_req: true } });
    for (const { id, habilidades_req } of vacantes) {
        // Las vacantes viejas mezclaban idiomas («Inglés - B2»): se conservan aparte y no cuentan para las 15
        const separadas = separarHabilidadesEIdiomas(habilidades_req);
        const normalizadas = [...normalizarListaHabilidades(separadas.habilidades), ...separadas.idiomas];
        if (igual(habilidades_req, normalizadas)) continue;
        cambios++;
        console.log(`Vacante ${id}: ${habilidades_req.join(", ")}  →  ${normalizadas.join(", ")}`);
        if (aplicar) await prisma.vacante.update({ where: { id }, data: { habilidades_req: normalizadas } });
    }
    console.log(cambios === 0
        ? "Nada que normalizar."
        : aplicar ? `Listo: ${cambios} registros normalizados.` : `${cambios} registros cambiarían. Para guardarlos: npm run datos:normalizar-habilidades -- --aplicar`);
}

main()
    .catch((e) => {
        console.error(e instanceof Error ? e.message : e);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
