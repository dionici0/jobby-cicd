import { describe, expect, it } from "vitest";
import { compararMigraciones, describirBase, nombreDeBase, revisarVariables, type Revision } from "./revision";

const COMPLETO = {
    DATABASE_URL: "postgresql://joby:secreta@db.ejemplo.com:5432/joby_prod",
    NEXT_PUBLIC_APP_URL: "https://jobychetumal.vercel.app",
    SESSION_SECRET: "s".repeat(64),
    ENCRYPTION_KEY: "e".repeat(32),
    POSTULAR_INTENT_SECRET: "p".repeat(64),
    CRON_SECRET: "c".repeat(32),
    RESEND_API_KEY: "re_clave_de_prueba",
    MINIMAX_API_KEY: "mm_clave",
    INTERRUPTOR_RELOJ: "apagado",
    INTERRUPTOR_TV: "apagado",
};

const de = (revisiones: Revision[], nombre: string) => revisiones.find((r) => r.nombre === nombre);

describe("produccion:revisar · variables (ticket 28)", () => {
    it("con todo definido no hay faltas y nunca muestra un valor secreto", () => {
        const r = revisarVariables(COMPLETO);
        expect(r.filter((x) => x.estado === "falta")).toEqual([]);
        const texto = JSON.stringify(r);
        for (const secreto of ["secreta", "s".repeat(64), "e".repeat(32), "re_clave_de_prueba", "mm_clave", "c".repeat(32)]) {
            expect(texto).not.toContain(secreto);
        }
        expect(de(r, "DATABASE_URL")?.detalle).toBe("db.ejemplo.com:5432/joby_prod");
    });

    it("RN-CTA-15 marca las claves que faltan o no sirven", () => {
        const r = revisarVariables({ ...COMPLETO, SESSION_SECRET: "", ENCRYPTION_KEY: "corta", POSTULAR_INTENT_SECRET: undefined });
        expect(de(r, "SESSION_SECRET")?.estado).toBe("falta");
        expect(de(r, "ENCRYPTION_KEY")?.detalle).toMatch(/32 caracteres/);
        expect(de(r, "POSTULAR_INTENT_SECRET")?.estado).toBe("falta");
    });

    it("POSTULAR_INTENT_SECRET igual a SESSION_SECRET es una falta", () => {
        const r = revisarVariables({ ...COMPLETO, POSTULAR_INTENT_SECRET: COMPLETO.SESSION_SECRET });
        expect(r.some((x) => x.nombre === "POSTULAR_INTENT_SECRET" && x.estado === "falta")).toBe(true);
    });

    it("sin CRON_SECRET la tarea diaria no corre", () => {
        expect(de(revisarVariables({ ...COMPLETO, CRON_SECRET: "" }), "CRON_SECRET")?.estado).toBe("falta");
    });

    it("DEC-087 el correo sale por Resend; con ZeptoMail avisa, y sin ninguna clave es una falta", () => {
        expect(de(revisarVariables(COMPLETO), "Correo")?.estado).toBe("ok");
        expect(de(revisarVariables({ ...COMPLETO, ZEPTOMAIL_TOKEN: "zm" }), "Correo")?.estado).toBe("aviso");
        expect(de(revisarVariables({ ...COMPLETO, RESEND_API_KEY: "" }), "Correo")?.estado).toBe("falta");
    });

    it("avisa si la base o la dirección pública son locales, o si la base es la del pooler", () => {
        expect(de(revisarVariables({ ...COMPLETO, DATABASE_URL: "postgresql://postgres@localhost:5432/joby" }), "DATABASE_URL")?.estado).toBe("aviso");
        expect(de(revisarVariables({ ...COMPLETO, DATABASE_URL: `${COMPLETO.DATABASE_URL}?pgbouncer=true` }), "DATABASE_URL")?.detalle).toMatch(/directa/);
        expect(de(revisarVariables({ ...COMPLETO, NEXT_PUBLIC_APP_URL: "http://localhost:3000" }), "NEXT_PUBLIC_APP_URL")?.estado).toBe("aviso");
    });

    it("el CV con IA encendido sin clave avisa; apagado, no", () => {
        expect(de(revisarVariables({ ...COMPLETO, MINIMAX_API_KEY: "" }), "MINIMAX_API_KEY")?.estado).toBe("aviso");
        expect(de(revisarVariables({ ...COMPLETO, MINIMAX_API_KEY: "", INTERRUPTOR_CV_IA: "apagado" }), "MINIMAX_API_KEY")).toBeUndefined();
    });

    it("DEC-094 con IA_PROVEEDOR=gemini revisa GEMINI_API_KEY y dice qué proveedor usará", () => {
        const conGemini = { ...COMPLETO, MINIMAX_API_KEY: "", IA_PROVEEDOR: "gemini" };
        expect(de(revisarVariables(conGemini), "GEMINI_API_KEY")).toMatchObject({ estado: "aviso", detalle: expect.stringContaining("Google Gemini") });
        expect(de(revisarVariables({ ...conGemini, GEMINI_API_KEY: "g_clave" }), "CV con IA")).toEqual({ nombre: "CV con IA", estado: "ok", detalle: "Usará Google Gemini." });
        expect(de(revisarVariables(COMPLETO), "CV con IA")?.detalle).toBe("Usará MiniMax.");
    });

    it("DEC-094 con MiniMax, GEMINI_API_KEY sola no cuenta como clave; un IA_PROVEEDOR desconocido avisa", () => {
        expect(de(revisarVariables({ ...COMPLETO, MINIMAX_API_KEY: "", GEMINI_API_KEY: "g_clave" }), "MINIMAX_API_KEY")?.estado).toBe("aviso");
        expect(de(revisarVariables({ ...COMPLETO, IA_PROVEEDOR: "google" }), "IA_PROVEEDOR")?.detalle).toContain("se usará MiniMax");
    });

    it("RN-GEN-01 resume cómo queda cada interruptor", () => {
        const detalle = de(revisarVariables({ ...COMPLETO, INTERRUPTOR_TV: "false" }), "Interruptores")?.detalle;
        expect(detalle).toContain("tv apagado");
        expect(detalle).toContain("reloj apagado");
        expect(detalle).toContain("cvIa encendido");
        expect(detalle).toContain("chat apagado");
    });

    it("DEC-088 avisa si el reloj o la cartelera siguen encendidos", () => {
        expect(revisarVariables(COMPLETO).filter((x) => x.estado === "aviso")).toEqual([]);
        const r = revisarVariables({ ...COMPLETO, INTERRUPTOR_RELOJ: undefined, INTERRUPTOR_TV: "" });
        expect(de(r, "INTERRUPTOR_RELOJ")?.estado).toBe("aviso");
        expect(de(r, "INTERRUPTOR_TV")?.estado).toBe("aviso");
    });
});

describe("produccion · base y migraciones", () => {
    it("describe la base sin usuario ni contraseña", () => {
        expect(describirBase("postgresql://u:clave@host.com/joby?sslmode=require")).toBe("host.com/joby");
        expect(describirBase("")).toBe("(sin DATABASE_URL)");
        expect(nombreDeBase("postgresql://u:clave@host.com:6543/joby_prod?x=1")).toBe("joby_prod");
        expect(nombreDeBase("no es url")).toBeNull();
    });

    const locales = ["20261103000000_migracion_base", "20261104201904_kan52", "20261123180000_kan44"];
    const aplicada = (nombre: string) => ({ nombre, terminada: true, revertida: false });

    it("una base vacía recibe todas; una con tablas y sin historial no se toca", () => {
        expect(compararMigraciones(locales, null, 0)).toEqual({ caso: "vacia" });
        expect(compararMigraciones(locales, null, 12)).toEqual({ caso: "sin-historial" });
    });

    it("lista las pendientes y las que el código no conoce", () => {
        expect(compararMigraciones(locales, [aplicada(locales[0]), aplicada("20270101000000_otra")], 30)).toEqual({
            caso: "con-historial", pendientes: [locales[1], locales[2]], desconocidas: ["20270101000000_otra"],
        });
        expect(compararMigraciones(locales, locales.map(aplicada), 30)).toEqual({ caso: "con-historial", pendientes: [], desconocidas: [] });
    });

    it("una migración que empezó y no terminó detiene todo", () => {
        expect(compararMigraciones(locales, [aplicada(locales[0]), { nombre: locales[1], terminada: false, revertida: false }], 30))
            .toEqual({ caso: "a-medias", migraciones: [locales[1]] });
    });
});
