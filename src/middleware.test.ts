import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "./middleware";

const ANA = "ana@utchetumal.edu.mx";
const TOKEN = "token-firmado";

function peticion(ruta: string, cookie?: string) {
    return new NextRequest(`http://localhost${ruta}`, cookie ? { headers: { cookie: `registro_pendiente=${cookie}` } } : undefined);
}

describe("middleware de registro pendiente (HZ-14)", () => {
    it.each([
        ["/", "%2F"],
        ["/login", "%2Flogin"],
        ["/registro?tipo=empresa", "%2Fregistro%3Ftipo%3Dempresa"],
    ])("con la cookie, manda %s a verificar y recuerda la página de origen", (ruta, desde) => {
        const respuesta = middleware(peticion(ruta, TOKEN));
        expect(respuesta.status).toBe(307);
        const destino = new URL(respuesta.headers.get("location")!);
        expect(destino.pathname).toBe("/verificar-correo");
        expect(destino.search).toContain(`desde=${desde}`);
    });

    it("conserva el redirect de /login para después de verificar", () => {
        const respuesta = middleware(peticion("/login?redirect=%2Fvacantes%2F5", TOKEN));
        const destino = new URL(respuesta.headers.get("location")!);
        expect(destino.searchParams.get("redirect")).toBe("/vacantes/5");
        expect(destino.searchParams.get("desde")).toBe("/login?redirect=%2Fvacantes%2F5");
    });

    it("sin la cookie, /, /login y /registro cargan normal", () => {
        for (const ruta of ["/", "/login", "/registro"]) {
            expect(middleware(peticion(ruta)).headers.get("location")).toBeNull();
        }
    });
});

describe("middleware sin correo en la dirección (HZ-95)", () => {
    it("HZ-95 la dirección a la pantalla del código ya no lleva el correo", () => {
        for (const ruta of ["/", "/login", "/registro"]) {
            const destino = new URL(middleware(peticion(ruta, TOKEN)).headers.get("location")!);
            expect(destino.searchParams.has("email")).toBe(false);
        }
    });

    it("HZ-95 /verificar-correo?email= ya no pone la cookie de otra persona", () => {
        expect(config.matcher).not.toContain("/verificar-correo");
        const respuesta = middleware(peticion(`/verificar-correo?email=${encodeURIComponent(ANA)}`));
        expect(respuesta.cookies.get("registro_pendiente")).toBeUndefined();
        expect(respuesta.headers.get("location")).toBeNull();
    });
});
