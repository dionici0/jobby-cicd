import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Configuración base de Vitest para bolsa-trabajo.
// Entorno `node`: cubre helpers puros (`src/lib`) y lógica de server actions.
// Los tests de componentes (jsdom + Testing Library) se añadirán en su fase.
export default defineConfig({
  test: {
    globals: true, // habilita el auto-cleanup de Testing Library entre tests
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // RN-CTA-15: la app no tiene claves de respaldo; las pruebas usan valores ficticios.
    env: {
      SESSION_SECRET: "clave-de-sesion-solo-para-pruebas",
      ENCRYPTION_KEY: "clave-cifrado-pruebas-32-chars!!", // exactamente 32 caracteres
      POSTULAR_INTENT_SECRET: "clave-de-intencion-solo-para-pruebas",
      // El chat y la comunidad vienen apagados si no existe su variable (RN-GEN-01). Las pruebas de esas funciones las
      // prueban encendidas; las de los interruptores los apagan con vi.stubEnv.
      INTERRUPTOR_CHAT: "true",
      INTERRUPTOR_COMUNIDAD: "true",
      INTERRUPTOR_ACREDITACIONES: "true",
    },
    coverage: {
      provider: "v8",
      // Reporte informativo sobre las capas de lógica; sin umbral (aún no hay CI).
      include: ["src/lib/**", "src/actions/**"],
    },
  },
  resolve: {
    alias: {
      // Espejo del alias `@/` -> `src` que usa el proyecto (tsconfig / Next).
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
