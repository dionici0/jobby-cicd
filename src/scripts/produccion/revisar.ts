import { PrismaClient } from "@prisma/client";
import { cargarEntornoDeProduccion, ICONO, leerHistorial, migracionesLocales } from "./entorno";
import { compararMigraciones, describirBase, revisarVariables } from "./revision";

// `npm run produccion:revisar`: revisa .env.produccion y la base de producción sin cambiar nada (ticket 28,
// docs/produccion.md). Nunca muestra el valor de una variable. Termina con error si algo falta.

async function main() {
    const archivo = cargarEntornoDeProduccion();
    console.log(`Revisando ${archivo} (no se cambia nada)\n`);

    const variables = revisarVariables(process.env);
    for (const v of variables) console.log(`${ICONO[v.estado]} ${v.nombre}: ${v.detalle}`);
    let hayFaltas = variables.some((v) => v.estado === "falta");

    if (!process.env.DATABASE_URL?.trim()) {
        console.log("\nSin DATABASE_URL no se revisa la base.");
        process.exitCode = 1;
        return;
    }

    console.log(`\nBase: ${describirBase(process.env.DATABASE_URL)}`);
    const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    try {
        const { tablas, historial } = await leerHistorial(prisma);
        const estado = compararMigraciones(migracionesLocales(), historial, tablas);
        if (estado.caso === "vacia") {
            console.log(`${ICONO.aviso} La base está vacía: aplica las migraciones con «npm run produccion:migrar».`);
        } else if (estado.caso === "sin-historial") {
            hayFaltas = true;
            console.log(`${ICONO.falta} La base tiene ${tablas} ${tablas === 1 ? "tabla" : "tablas"}, pero no el historial de migraciones de Prisma. Como no hay`);
            console.log("   usuarios reales, usa una base nueva y vacía (ver «Opción B» en docs/produccion.md).");
        } else if (estado.caso === "a-medias") {
            hayFaltas = true;
            console.log(`${ICONO.falta} Migraciones que empezaron y no terminaron: ${estado.migraciones.join(", ")}. Ver docs/produccion.md.`);
        } else {
            if (estado.pendientes.length) {
                console.log(`${ICONO.aviso} Faltan ${estado.pendientes.length} migraciones: aplícalas con «npm run produccion:migrar».`);
                for (const m of estado.pendientes) console.log(`   - ${m}`);
            } else {
                console.log(`${ICONO.ok} Migraciones al día (${historial!.filter((m) => m.terminada).length} aplicadas).`);
            }
            if (estado.desconocidas.length) {
                console.log(`${ICONO.aviso} La base tiene migraciones que este código no conoce: ${estado.desconocidas.join(", ")}.`);
                console.log("   ¿Estás en la rama correcta (main con lo último de develop)?");
            }
            if (!estado.pendientes.length) {
                const superadmins = await prisma.admin.count({ where: { esSuperAdmin: true, usuario: { estadoCuenta: "ACTIVA" } } });
                if (superadmins) console.log(`${ICONO.ok} Hay ${superadmins} superadmin activo.`);
                else console.log(`${ICONO.aviso} No hay superadmin: créalo con «npm run produccion:admin».`);
                const porRol = await prisma.user.groupBy({ by: ["rol"], _count: { _all: true } });
                console.log(`   Cuentas: ${porRol.map((g) => `${g.rol} ${g._count._all}`).join(", ") || "ninguna"}.`);
            }
        }
    } finally {
        await prisma.$disconnect();
    }
    if (hayFaltas) process.exitCode = 1;
}

main().catch((e) => {
    console.error(`${ICONO.falta} ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
});
