import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { cargarEntornoDeProduccion, ICONO, leerHistorial, migracionesLocales, RAIZ } from "./entorno";
import { compararMigraciones, describirBase, nombreDeBase } from "./revision";

// `npm run produccion:migrar -- --confirmar <nombre de la base>`: aplica con `prisma migrate deploy` las migraciones
// que faltan en la base de .env.produccion (ticket 28, docs/produccion.md). Sin --confirmar solo dice qué haría.
// Nunca borra la base ni usa `migrate reset` o `db push`.

async function main() {
    const archivo = cargarEntornoDeProduccion();
    const url = process.env.DATABASE_URL;
    const base = nombreDeBase(url);
    if (!url?.trim() || !base) throw new Error(`${archivo} no tiene un DATABASE_URL válido.`);

    console.log(`Base: ${describirBase(url)} (de ${archivo})`);
    if (/pgbouncer=true|-pooler\./i.test(url)) {
        console.log(`${ICONO.aviso} Es la conexión con pooler; si la migración falla, usa la conexión directa en ${archivo}.`);
    }

    const prisma = new PrismaClient({ datasourceUrl: url });
    let pendientes: string[];
    try {
        const { tablas, historial } = await leerHistorial(prisma);
        const locales = migracionesLocales();
        const estado = compararMigraciones(locales, historial, tablas);
        if (estado.caso === "sin-historial") {
            throw new Error("La base tiene tablas pero no el historial de migraciones. Usa una base nueva y vacía (docs/produccion.md, opción B).");
        }
        if (estado.caso === "a-medias") {
            throw new Error(`Hay migraciones que no terminaron (${estado.migraciones.join(", ")}). Revísalas antes de seguir (docs/produccion.md).`);
        }
        pendientes = estado.caso === "vacia" ? locales : estado.pendientes;
    } finally {
        await prisma.$disconnect();
    }

    if (!pendientes.length) {
        console.log(`${ICONO.ok} No falta ninguna migración.`);
        return;
    }
    console.log(`Se aplicarían ${pendientes.length} migraciones:`);
    for (const m of pendientes) console.log(`   - ${m}`);

    const argv = process.argv.slice(2);
    const confirmacion = argv[argv.indexOf("--confirmar") + 1];
    if (!argv.includes("--confirmar") || confirmacion !== base) {
        console.log(`\nPara aplicarlas, confirma escribiendo el nombre de la base:\n  npm run produccion:migrar -- --confirmar ${base}`);
        return;
    }

    const resultado = spawnSync("npx", ["prisma", "migrate", "deploy"], { cwd: RAIZ, env: process.env, stdio: "inherit" });
    if (resultado.status !== 0) throw new Error("prisma migrate deploy no terminó bien. No sigas con el despliegue; revisa el error de arriba.");
    console.log(`\n${ICONO.ok} Migraciones aplicadas. Sigue con «npm run produccion:revisar».`);
}

main().catch((e) => {
    console.error(`${ICONO.falta} ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
});
