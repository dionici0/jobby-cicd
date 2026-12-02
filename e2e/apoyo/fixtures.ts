import { test as base, expect, type Page } from "@playwright/test";

// `test` de las pruebas de Joby: cada página lleva un rótulo abajo con el paso actual (para que el video se
// entienda), junta los avisos (toasts) y falla la prueba si hubo errores de JavaScript, de consola o respuestas 5xx.

const SCRIPT_ROTULO = `
(() => {
  const pintar = () => {
    let t = ""; try { t = localStorage.getItem("__rotulo") || ""; } catch {}
    let el = document.getElementById("__rotulo");
    if (!t) { el?.remove(); return; }
    if (!el) {
      el = document.createElement("div"); el.id = "__rotulo";
      el.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:2147483647;pointer-events:none;" +
        "background:rgba(17,24,39,.88);color:#fff;font:600 15px/1.35 system-ui,sans-serif;padding:8px 14px;border-radius:10px;max-width:80%;text-align:center";
      (document.body || document.documentElement).appendChild(el);
    }
    el.textContent = t;
  };
  document.addEventListener("DOMContentLoaded", pintar);
  setInterval(pintar, 400);
  const vistos = new WeakSet();
  setInterval(() => {
    document.querySelectorAll("[data-sonner-toast]").forEach((t) => {
      if (vistos.has(t) || t.getAttribute("data-type") === "loading") return;
      vistos.add(t);
      console.info("__toast", (t.getAttribute("data-type") || "") + ": " + t.innerText.split(String.fromCharCode(10)).join(" ").trim());
    });
  }, 250);
})();`;

type Opciones = {
    /** Errores de la página que la prueba espera (por ejemplo, un 4xx buscado). */
    erroresPermitidos: RegExp[];
};

export const test = base.extend<Opciones>({
    erroresPermitidos: [[], { option: true }],
    // (`usar` es el `use` de Playwright; con ese nombre la regla de hooks de React lo confunde con un hook)
    page: async ({ page, erroresPermitidos }, usar, testInfo) => {
        const errores: string[] = [];
        const avisos: string[] = [];
        await page.addInitScript(SCRIPT_ROTULO);
        page.on("pageerror", (e) => errores.push(`Error de JavaScript en ${page.url()}: ${e.message}`));
        page.on("console", (m) => {
            const texto = m.text();
            if (texto.startsWith("__toast ")) return void avisos.push(texto.slice(8));
            if (m.type() !== "error") return;
            // El navegador avisa así de los 4xx que la app espera (por ejemplo, un login con contraseña mala)
            if (/Failed to load resource: the server responded with a status of 4\d\d/.test(texto)) return;
            errores.push(`Consola (${page.url()}): ${texto}`);
        });
        page.on("response", (r) => {
            if (r.status() >= 500) errores.push(`HTTP ${r.status()} en ${r.request().method()} ${r.url()}`);
        });
        await usar(page);
        if (avisos.length) await testInfo.attach("Avisos en pantalla", { body: avisos.join("\n"), contentType: "text/plain" });
        if (errores.length) await testInfo.attach("Errores de la página", { body: errores.join("\n"), contentType: "text/plain" });
        const inesperados = errores.filter((e) => !erroresPermitidos.some((r) => r.test(e)));
        expect(inesperados, "La página no debe tener errores de JavaScript, de consola ni 5xx").toEqual([]);
    },
});

export { expect };

/** Pone el rótulo del video (persiste entre páginas del mismo sitio). */
export async function rotulo(page: Page, texto: string): Promise<void> {
    if (!page.url().startsWith("http")) return;
    await page.evaluate((t) => { try { localStorage.setItem("__rotulo", t); } catch { /* sin almacenamiento */ } }, texto).catch(() => {});
}

/** Un paso con nombre: aparece en el reporte, en la traza y en el rótulo del video. */
export async function paso<T>(page: Page, nombre: string, fn: () => Promise<T>): Promise<T> {
    return test.step(nombre, async () => {
        await rotulo(page, nombre);
        const resultado = await fn();
        await rotulo(page, nombre);
        await page.waitForTimeout(400);
        return resultado;
    });
}
