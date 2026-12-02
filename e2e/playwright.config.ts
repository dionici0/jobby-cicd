import { defineConfig } from "@playwright/test";
import { E2E, RAIZ, entornoApp } from "./apoyo/entorno";

// Pruebas de punta a punta de Joby (ver e2e/README.md). Una sola a la vez: comparten la base joby_test_*.
export default defineConfig({
    testDir: ".",
    testMatch: /.*\.e2e\.ts$/,
    outputDir: "./.resultados/pruebas",
    fullyParallel: false,
    workers: 1,
    retries: 0,
    timeout: 180_000,
    expect: { timeout: 15_000 },
    reporter: [["list"], ["html", { outputFolder: "./.reporte", open: "never" }]],
    globalSetup: "./apoyo/preparar.ts",
    use: {
        baseURL: E2E.base,
        locale: "es-MX",
        timezoneId: "America/Cancun",
        viewport: { width: 1280, height: 800 },
        video: "on",
        screenshot: "on",
        trace: "on",
        actionTimeout: 15_000,
        navigationTimeout: 30_000,
        launchOptions: { slowMo: Number(process.env.E2E_LENTO ?? 80) },
    },
    webServer: [
        {
            command: "node e2e/apoyo/zepto-falso.mjs",
            cwd: RAIZ,
            url: `${E2E.correoFalso}/lista`,
            reuseExistingServer: true,
        },
        {
            // La app ya compilada con `npm run e2e:compilar`
            command: `npx next start -p ${E2E.puerto}`,
            cwd: RAIZ,
            url: `${E2E.base}/login`,
            reuseExistingServer: true,
            timeout: 60_000,
            env: entornoApp(),
        },
    ],
});
