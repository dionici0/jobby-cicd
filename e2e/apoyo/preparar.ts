import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { ARCHIVO_CLAVES, DIR_RESULTADOS, E2E, RAIZ, verificarBaseDePrueba } from "./entorno";
import { crearArchivosDePrueba } from "./archivos";
import type { Claves } from "./acciones";

// Antes de cada corrida, sin borrar nada: aplica las migraciones pendientes y el seed (que solo crea lo que falta)
// en la base joby_test_*. Cada prueba crea sus propios datos con correos, RFC y matrículas únicos, así que la base
// no tiene que estar vacía. Para empezar de cero: `npm run e2e:borrar-bd` (lo corre una persona; borra la base).
//
// Las contraseñas del admin y de las empresas del seed se generan la primera vez y se guardan en
// e2e/.resultados/claves.json (no se sube). Si la base se creó con otras, la preparación lo dice y se detiene.

const nuevaClave = () => `E2e-${randomBytes(6).toString("hex")}-Aa9!`;

function leerOCrearClaves(): Claves {
    if (fs.existsSync(ARCHIVO_CLAVES)) return JSON.parse(fs.readFileSync(ARCHIVO_CLAVES, "utf8"));
    const claves = { admin: nuevaClave(), empresas: nuevaClave(), prueba: nuevaClave() };
    fs.writeFileSync(ARCHIVO_CLAVES, JSON.stringify(claves));
    return claves;
}

async function comprobarClave(bd: PrismaClient, correo: string, clave: string, cual: string) {
    const usuario = await bd.user.findUnique({ where: { correo }, select: { password_hash: true } });
    if (usuario && !(await bcrypt.compare(clave, usuario.password_hash ?? ""))) {
        throw new Error(
            `La base ${new URL(E2E.bd).pathname.slice(1)} ya tiene ${cual} (${correo}) con otra contraseña que la de ` +
            `e2e/.resultados/claves.json. Usa otra base joby_test_* o bórrala con «npm run e2e:borrar-bd».`,
        );
    }
}

export default async function preparar(): Promise<void> {
    verificarBaseDePrueba();
    fs.mkdirSync(DIR_RESULTADOS, { recursive: true });
    const claves = leerOCrearClaves();
    const env = { ...process.env, DATABASE_URL: E2E.bd };
    execFileSync("npx", ["prisma", "migrate", "deploy"], { cwd: RAIZ, env, stdio: "pipe" });
    const bd = new PrismaClient({ datasourceUrl: E2E.bd });
    try {
        await comprobarClave(bd, "admin@utchetumal.edu.mx", claves.admin, "un admin");
        await comprobarClave(bd, "contacto@techsolutions.com", claves.empresas, "las empresas del seed");
    } finally {
        await bd.$disconnect();
    }
    execFileSync("npx", ["tsx", "prisma/seed.ts"], {
        cwd: RAIZ,
        env: { ...env, ADMIN_PASSWORD: claves.admin, SEED_EMPRESAS_PASSWORD: claves.empresas },
        stdio: "pipe",
    });
    await crearArchivosDePrueba();
}
