import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

function limpiar(desde?: string) {
    const query = desde === undefined ? "" : `?desde=${encodeURIComponent(desde)}`;
    return GET(new NextRequest(`http://localhost/verificar-correo/limpiar${query}`, {
        headers: { cookie: "registro_pendiente=ana@utchetumal.edu.mx" },
    }));
}

describe("GET /verificar-correo/limpiar (HZ-14)", () => {
    it("borra la cookie registro_pendiente en todo el sitio", () => {
        const cookie = limpiar("/").headers.get("set-cookie") ?? "";
        expect(cookie).toMatch(/^registro_pendiente=;/);
        expect(cookie).toContain("Path=/");
        expect(cookie).toContain("Expires=Thu, 01 Jan 1970");
    });

    it.each([
        ["/", "http://localhost/"],
        ["/login", "http://localhost/login"],
        ["/registro?tipo=empresa", "http://localhost/registro?tipo=empresa"],
    ])("regresa a %s", (desde, esperado) => {
        const respuesta = limpiar(desde);
        expect(respuesta.status).toBe(307);
        expect(respuesta.headers.get("location")).toBe(esperado);
    });

    it.each([undefined, "https://evil.test/", "//evil.test", "/admin/inicio"])("con desde=%j manda a /login", (desde) => {
        expect(limpiar(desde).headers.get("location")).toBe("http://localhost/login");
    });
});
