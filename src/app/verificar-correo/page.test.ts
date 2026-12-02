import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { ReactElement } from "react";

const mocks = vi.hoisted(() => ({
    obtener: vi.fn(),
    cookieHas: vi.fn(),
    redirect: vi.fn((destino: string) => { throw new Error(`NEXT_REDIRECT:${destino}`); }),
}));

vi.mock("@/lib/registro/accesoPendiente", () => ({ obtenerRegistroPendiente: mocks.obtener }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ has: mocks.cookieHas })) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("./OTPClient", () => ({ default: () => null }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));

import VerificarCorreoPage from "./page";
import { middleware } from "@/middleware";
import { GET as limpiarCookie } from "./limpiar/route";

const ANA = "ana@utchetumal.edu.mx";
const pendiente = { id: 3, correo: ANA, ultimo_reenvio_at: null, intentos_reenvio: 0, verifiedAt: null };

type PropsPantalla = { email: string; redirect?: string; initialCooldown: number; isInitiallyBlocked: boolean };

async function abrirPagina(params: Record<string, string>) {
    try {
        const pagina = (await VerificarCorreoPage({ searchParams: Promise.resolve(params) })) as ReactElement<{ children: ReactElement<PropsPantalla> }>;
        return { pantalla: pagina.props.children.props };
    } catch (error) {
        return { redirige: (error as Error).message.replace("NEXT_REDIRECT:", "") };
    }
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookieHas.mockReturnValue(false);
    mocks.obtener.mockResolvedValue(null);
});

describe("/verificar-correo sin acceso al registro (HZ-93, HZ-95)", () => {
    it("HZ-95 con solo ?email= no abre la pantalla de otra persona: pide iniciar sesión", async () => {
        expect(await abrirPagina({ email: ANA })).toEqual({
            redirige: "/verificar-correo/limpiar?desde=%2Flogin%3Faviso%3Dverificar",
        });
    });

    it("HZ-93 con acceso, la pantalla usa el correo del acceso y no el de la dirección", async () => {
        mocks.obtener.mockResolvedValue(pendiente);
        const { pantalla } = await abrirPagina({ email: "otra@utchetumal.edu.mx" });
        expect(pantalla).toMatchObject({ email: ANA, initialCooldown: 0, isInitiallyBlocked: false });
    });

    it.each([
        ["https://google.com", undefined],
        ["//evil.example", undefined],
        ["/\\evil.example", undefined],
        ["/v/abc123", "/v/abc123"],
    ])("RN-CTA-09 el redirect %s llega a la pantalla como %s", async (redirect, esperado) => {
        mocks.obtener.mockResolvedValue(pendiente);
        const { pantalla } = await abrirPagina({ redirect });
        expect(pantalla?.redirect).toBe(esperado);
    });

    it("RN-CTA-04 DEC-078 la espera sale de la base: tras el cuarto reenvío, 24 horas", async () => {
        mocks.obtener.mockResolvedValue({ ...pendiente, intentos_reenvio: 4, ultimo_reenvio_at: new Date(Date.now() - 3600_000) });
        const { pantalla } = await abrirPagina({});
        expect(pantalla?.isInitiallyBlocked).toBe(true);
        expect(pantalla?.initialCooldown).toBeGreaterThan(22.9 * 3600);
        expect(pantalla?.initialCooldown).toBeLessThanOrEqual(23 * 3600);
    });

    it("RN-CTA-04 DEC-078 pasadas las 24 horas, ya puede pedir otro código", async () => {
        mocks.obtener.mockResolvedValue({ ...pendiente, intentos_reenvio: 4, ultimo_reenvio_at: new Date(Date.now() - 25 * 3600_000) });
        expect((await abrirPagina({})).pantalla).toMatchObject({ isInitiallyBlocked: false, initialCooldown: 0 });
    });
});

describe("/verificar-correo con una cookie que ya no aplica (HZ-14)", () => {
    it("con la cookie de un registro que ya no aplica, manda a limpiarla y conserva la página de origen", async () => {
        mocks.cookieHas.mockReturnValue(true);
        expect(await abrirPagina({ desde: "/registro?tipo=empresa" })).toEqual({
            redirige: "/verificar-correo/limpiar?desde=%2Fregistro%3Ftipo%3Dempresa",
        });
    });

    it("sin página de origen, la limpia y vuelve al login", async () => {
        mocks.cookieHas.mockReturnValue(true);
        expect(await abrirPagina({})).toEqual({ redirige: "/verificar-correo/limpiar" });
    });

    it.each(["/", "/login", "/registro"])("HZ-14 con la cookie de un correo verificado, %s termina cargando normal", async (ruta) => {
        let cookie: string | undefined = "token-de-una-cuenta-verificada";
        let url = new URL(`http://localhost${ruta}`);

        for (let salto = 0; salto < 5; salto++) {
            mocks.cookieHas.mockReturnValue(Boolean(cookie));
            const encabezados = cookie ? { headers: { cookie: `registro_pendiente=${cookie}` } } : undefined;
            if (url.pathname === "/verificar-correo/limpiar") {
                const respuesta = limpiarCookie(new NextRequest(url, encabezados));
                if (/^registro_pendiente=;/.test(respuesta.headers.get("set-cookie") ?? "")) cookie = undefined;
                url = new URL(respuesta.headers.get("location")!);
                continue;
            }
            if (url.pathname === "/verificar-correo") {
                const { redirige } = await abrirPagina(Object.fromEntries(url.searchParams));
                url = new URL(redirige!, url);
                continue;
            }
            const respuesta = middleware(new NextRequest(url, encabezados));
            const location = respuesta.headers.get("location");
            if (!location) break;
            url = new URL(location);
        }

        expect(url.pathname).toBe(ruta);
        expect(cookie).toBeUndefined();
        expect(middleware(new NextRequest(url)).headers.get("location")).toBeNull();
    });
});
