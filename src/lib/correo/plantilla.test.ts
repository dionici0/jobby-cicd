import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armarCorreo, enlaceDeJoby, escaparHtml } from "./plantilla";

beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://joby.test");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("VERCEL_URL", "");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

const base = { title: "Tu candidatura", message: "Primera línea\nSegunda línea" };

describe("escaparHtml", () => {
    it("HZ-71 escapa los cinco caracteres que abren HTML", () => {
        expect(escaparHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    });
});

describe("armarCorreo", () => {
    it("RN-NOT-01 HZ-71 un mensaje con un enlace llega como texto, sin enlace", () => {
        const { html, texto } = armarCorreo({
            title: "<b>Decisión</b>",
            message: '<a href="https://ejemplo.com">Confirma tus datos aquí</a>',
            buttonText: "<img src=x onerror=alert(1)>",
            buttonUrl: "https://joby.test/mis-postulaciones",
        });
        expect(html).not.toContain('<a href="https://ejemplo.com">');
        expect(html).toContain("&lt;a href=&quot;https://ejemplo.com&quot;&gt;Confirma tus datos aquí&lt;/a&gt;");
        expect(html).toContain("&lt;b&gt;Decisión&lt;/b&gt;");
        expect(html).not.toContain("<img");
        expect(html.match(/<a /g)).toHaveLength(1);
        // El texto plano lleva el mensaje tal cual: no es HTML
        expect(texto).toContain('<a href="https://ejemplo.com">Confirma tus datos aquí</a>');
    });

    it("conserva los saltos de línea del mensaje", () => {
        const { html, texto } = armarCorreo(base);
        expect(html).toContain("white-space: pre-line;\">Primera línea\nSegunda línea</p>");
        expect(texto).toContain("Primera línea\nSegunda línea");
    });

    it("escapa el & de la dirección del botón dentro del atributo", () => {
        const { html, texto } = armarCorreo({ ...base, buttonText: "Ir", buttonUrl: "https://joby.test/login?tipo=empresa&aviso=verificar" });
        expect(html).toContain('href="https://joby.test/login?tipo=empresa&amp;aviso=verificar"');
        expect(texto).toContain("Ir: https://joby.test/login?tipo=empresa&aviso=verificar");
    });

    it("sin botón no pone enlace", () => {
        expect(armarCorreo(base).html).not.toContain("<a ");
        expect(armarCorreo({ ...base, buttonText: "Ir" }).html).not.toContain("<a ");
    });

    it("pone el código en un recuadro y la nota debajo, también en el texto plano", () => {
        const { html, texto } = armarCorreo({ ...base, codigo: "123456", nota: "Vence en 15 minutos.\n\nSi no fuiste tú, ignóralo." });
        expect(html).toContain("letter-spacing:10px;\">123456</span>");
        expect(html.indexOf("123456")).toBeLessThan(html.indexOf("Vence en 15 minutos."));
        expect(texto).toContain("Código: 123456");
        expect(texto).toContain("Vence en 15 minutos.\n\nSi no fuiste tú, ignóralo.");
    });

    it.each([
        ["SUCCESS", "#0d9488", "#ccfbf1"],
        ["WARNING", "#d97706", "#fef3c7"],
        ["DANGER", "#dc2626", "#fee2e2"],
        ["INFO", "#4f46e5", "#e0e7ff"],
    ] as const)("usa los colores de %s", (type, fondo, texto) => {
        const { html } = armarCorreo({ ...base, type });
        expect(html).toContain(`background-color:${fondo}`);
        expect(html).toContain(`color:${texto}`);
    });

    it("sin tipo usa los colores de INFO", () => {
        expect(armarCorreo(base).html).toContain("background-color:#4f46e5");
    });
});

describe("enlaceDeJoby", () => {
    it("HZ-71 arma una ruta relativa con la dirección de Joby", () => {
        expect(enlaceDeJoby("/mis-postulaciones?pestana=1")).toBe("https://joby.test/mis-postulaciones?pestana=1");
    });

    it("acepta una dirección completa de Joby", () => {
        expect(enlaceDeJoby("https://joby.test/empresa/inicio")).toBe("https://joby.test/empresa/inicio");
    });

    it("acepta la dirección de Vercel del despliegue", () => {
        vi.stubEnv("VERCEL_URL", "joby-abc123.vercel.app");
        expect(enlaceDeJoby("https://joby-abc123.vercel.app/inicio")).toBe("https://joby-abc123.vercel.app/inicio");
    });

    it.each([
        "https://ejemplo.com/phishing",
        "https://joby.test.ejemplo.com/inicio",
        "//ejemplo.com/inicio",
        "/\\ejemplo.com/inicio",
        "/\t/ejemplo.com/inicio",
        "/\n/ejemplo.com/inicio",
        "javascript:alert(1)",
        "mailto:alguien@ejemplo.com",
        "no es una dirección",
        "",
    ])("HZ-71 rechaza %j", (url) => {
        expect(enlaceDeJoby(url)).toBeNull();
    });
});
