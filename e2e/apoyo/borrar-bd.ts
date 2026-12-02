// Borra la base de las pruebas de punta a punta y sus contraseñas, para empezar de cero.
// Uso (lo corre una persona): E2E_DATABASE_URL=... npm run e2e:borrar-bd
// Solo acepta una base local joby_test_*. Prisma pide confirmación si lo corre un agente.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { ARCHIVO_CLAVES, E2E, RAIZ, verificarBaseDePrueba } from "./entorno";

verificarBaseDePrueba();
const resultado = spawnSync("npx", ["prisma", "migrate", "reset", "--force", "--skip-seed", "--skip-generate"], {
    cwd: RAIZ,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: E2E.bd },
});
if (resultado.status === 0) fs.rmSync(ARCHIVO_CLAVES, { force: true });
process.exit(resultado.status ?? 1);
