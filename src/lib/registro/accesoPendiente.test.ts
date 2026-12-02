import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUser: vi.fn(), cookieGet: vi.fn(), cookieSet: vi.fn(), getSession: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));
vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: mocks.cookieGet, set: mocks.cookieSet })) }));

import { SignJWT } from "jose";
import {
    establecerAccesoPendiente, firmarAcceso, leerAcceso, obtenerRegistroPendiente, registroDelAcceso,
} from "./accesoPendiente";

const ANA = { id: 3, correo: "ana@utchetumal.edu.mx" };
const pendiente = { ...ANA, rol: "ESTUDIANTE", verifiedAt: null, estadoCuenta: "PENDIENTE" as const };

beforeEach(() => {
    vi.resetAllMocks();
    vi.useRealTimers();
    mocks.findUser.mockResolvedValue(pendiente);
    mocks.getSession.mockResolvedValue(null);
});

describe("acceso firmado al registro pendiente (HZ-93, HZ-95)", () => {
    it("HZ-93 un token firmado se lee con el mismo uso", async () => {
        expect(await leerAcceso(await firmarAcceso(ANA, "cookie"), "cookie")).toEqual({ id: 3, huella: expect.any(String) });
    });

    it("HZ-93 un token de un uso no sirve para otro", async () => {
        const deCookie = await firmarAcceso(ANA, "cookie");
        expect(await leerAcceso(deCookie, "app")).toBeNull();
    });

    it("HZ-93 un token firmado con la clave de sesión no sirve", async () => {
        const falso = await new SignJWT({ correo: ANA.correo }).setProtectedHeader({ alg: "HS256" })
            .setSubject("3").setAudience("cookie").setExpirationTime("1h")
            .sign(new TextEncoder().encode(process.env.SESSION_SECRET!));
        expect(await leerAcceso(falso, "cookie")).toBeNull();
    });

    it("HZ-95 un correo en claro (la cookie de antes) no sirve", async () => {
        expect(await leerAcceso(ANA.correo, "cookie")).toBeNull();
    });

    it("la cookie vence a los 15 minutos y el token de la app a las 24 horas", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("2026-11-04T12:00:00Z"));
        const cookie = await firmarAcceso(ANA, "cookie");
        const app = await firmarAcceso(ANA, "app");
        vi.setSystemTime(new Date("2026-11-04T12:16:00Z"));
        expect(await leerAcceso(cookie, "cookie")).toBeNull();
        expect(await leerAcceso(app, "app")).toMatchObject({ id: 3 });
        vi.setSystemTime(new Date("2026-11-05T12:01:00Z"));
        expect(await leerAcceso(app, "app")).toBeNull();
    });

    it.each([
        ["ya verificada", { ...pendiente, verifiedAt: new Date(), estadoCuenta: "ACTIVA" as const }],
        ["desactivada", { ...pendiente, estadoCuenta: "DESACTIVADA" as const }],
        ["cuyo correo cambió", { ...pendiente, correo: "otra@utchetumal.edu.mx" }],
        ["de admin", { ...pendiente, rol: "ADMIN" }],
        ["que ya no existe", null],
    ])("HZ-93 el token de una cuenta %s no da acceso", async (_caso, cuenta) => {
        mocks.findUser.mockResolvedValue(cuenta);
        expect(await registroDelAcceso(await firmarAcceso(ANA, "app"), "app")).toBeNull();
    });

    it("HZ-93 la cookie del navegador da acceso a su registro", async () => {
        mocks.cookieGet.mockReturnValue({ value: await firmarAcceso(ANA, "cookie") });
        expect(await obtenerRegistroPendiente()).toEqual(pendiente);
        expect(mocks.findUser).toHaveBeenCalledWith({ where: { id: 3 } });
    });

    it("HZ-93 una sesión abierta de una cuenta sin verificar también da acceso", async () => {
        mocks.cookieGet.mockReturnValue(undefined);
        mocks.getSession.mockResolvedValue({ userId: 3 });
        expect(await obtenerRegistroPendiente()).toEqual(pendiente);
    });

    it("HZ-95 sin cookie firmada ni sesión, no hay acceso", async () => {
        mocks.cookieGet.mockReturnValue({ value: ANA.correo });
        expect(await obtenerRegistroPendiente()).toBeNull();
    });

    it("la cookie es httpOnly y dura 15 minutos", async () => {
        await establecerAccesoPendiente(ANA);
        expect(mocks.cookieSet).toHaveBeenCalledWith("registro_pendiente", expect.any(String), expect.objectContaining({ httpOnly: true, maxAge: 900, sameSite: "lax" }));
        expect(mocks.cookieSet.mock.calls[0][1]).not.toContain(ANA.correo);
    });

    it("HZ-95 el token no lleva el correo, ni en claro ni al decodificarlo", async () => {
        for (const uso of ["cookie", "app"] as const) {
            const token = await firmarAcceso(ANA, uso);
            const contenido = Buffer.from(token.split(".")[1], "base64url").toString("utf8");
            expect(contenido).not.toContain(ANA.correo);
            expect(contenido).not.toContain("ana");
        }
    });
});
