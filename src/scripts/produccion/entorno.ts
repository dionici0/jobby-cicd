import fs from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";
import type { PrismaClient } from "@prisma/client";
import type { Historial } from "./revision";

// Lo que comparten los scripts de producción (ticket 28, docs/produccion.md).

export const RAIZ = path.resolve(__dirname, "..", "..", "..");
export const ARCHIVO_POR_OMISION = ".env.produccion";

/**
 * Carga `.env.produccion` (o el archivo de `--env <archivo>`). Sus valores ganan sobre los de la terminal: así un
 * DATABASE_URL que quedó en la terminal nunca manda los cambios a otra base.
 */
export function cargarEntornoDeProduccion(argv = process.argv.slice(2)): string {
    const i = argv.indexOf("--env");
    const archivo = path.resolve(RAIZ, i >= 0 && argv[i + 1] ? argv[i + 1] : ARCHIVO_POR_OMISION);
    if (!fs.existsSync(archivo)) {
        throw new Error(
            `No existe ${path.relative(RAIZ, archivo) || archivo}. Cópialo de .env.example y llénalo con los valores de producción ` +
            "(o bájalos de Vercel con «vercel env pull .env.produccion --environment=production»). Ver docs/produccion.md.",
        );
    }
    const variables = parseEnv(fs.readFileSync(archivo, "utf8"));
    for (const [nombre, valor] of Object.entries(variables)) process.env[nombre] = valor;
    return archivo.startsWith(RAIZ + path.sep) ? path.relative(RAIZ, archivo) : archivo;
}

/** Las migraciones del repo, en orden. */
export function migracionesLocales(): string[] {
    const dir = path.join(RAIZ, "prisma", "migrations");
    return fs.readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, "migration.sql")))
        .map((d) => d.name)
        .sort();
}

/** Cuántas tablas tiene el esquema `public` y qué migraciones registró Prisma (null si no hay tabla de historial). */
export async function leerHistorial(prisma: PrismaClient): Promise<{ tablas: number; historial: Historial | null }> {
    const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`;
    try {
        const filas = await prisma.$queryRaw<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }[]>`
            SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY migration_name`;
        return { tablas: n, historial: filas.map((f) => ({ nombre: f.migration_name, terminada: !!f.finished_at, revertida: !!f.rolled_back_at })) };
    } catch {
        return { tablas: n, historial: null };
    }
}

export const ICONO = { ok: "✅", aviso: "⚠️ ", falta: "❌" } as const;
