// Compila la app con las variables de las pruebas (NEXT_PUBLIC_APP_URL se fija al compilar).
// Uso: E2E_DATABASE_URL=... npm run e2e:compilar
import { spawnSync } from "node:child_process";
import { RAIZ, entornoApp, verificarBaseDePrueba } from "./entorno";

verificarBaseDePrueba();
const resultado = spawnSync("npx", ["next", "build"], {
    cwd: RAIZ,
    stdio: "inherit",
    env: { ...process.env, ...entornoApp() },
});
process.exit(resultado.status ?? 1);
