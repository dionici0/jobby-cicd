import { PrismaClient } from "@prisma/client";
import { crearSuperAdminDesdeEntorno } from "../superAdmin";
import { cargarEntornoDeProduccion, ICONO } from "./entorno";
import { describirBase } from "./revision";

// `npm run produccion:admin`: crea el primer superadmin en la base de .env.produccion con ADMIN_EMAIL y ADMIN_PASSWORD
// (DEC-048, ticket 28). Si ya existe, no cambia nada. La contraseña nunca se muestra.

async function main() {
    const archivo = cargarEntornoDeProduccion();
    console.log(`Base: ${describirBase(process.env.DATABASE_URL)} (de ${archivo})`);
    const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
    try {
        const { correo, creado } = await crearSuperAdminDesdeEntorno(prisma);
        if (!creado) console.log(`${ICONO.ok} El superadmin ${correo} ya existe. No se cambió nada.`);
        else console.log(`${ICONO.ok} Superadmin creado: ${correo} (la contraseña es la de ADMIN_PASSWORD). Al entrar, el panel pide su nombre.`);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((e) => {
    console.error(`${ICONO.falta} ${e instanceof Error ? e.message : e}`);
    console.error("No se creó ningún administrador.");
    process.exitCode = 1;
});
