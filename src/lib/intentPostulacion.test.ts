import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

const cookieStore = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => cookieStore) }));

import { crearIntencionPostular, esRutaInternaPermitida, intencionEsDe, leerIntencionPostular } from "./intentPostulacion";

describe("esRutaInternaPermitida", () => {
    it("acepta rutas internas de vacante y empresa", () => {
        expect(esRutaInternaPermitida("/v/abc123")).toBe(true);
        expect(esRutaInternaPermitida("/e/abc123?vacante=xyz")).toBe(true);
        expect(esRutaInternaPermitida("/perfil-publico-empresa/abc?vacante=xyz&algo=1")).toBe(true);
    });

    it("rechaza rutas externas o esquemas diferentes", () => {
        expect(esRutaInternaPermitida("https://otro.com/v/abc")).toBe(false);
        expect(esRutaInternaPermitida("//otro.com/v/abc")).toBe(false);
        expect(esRutaInternaPermitida("/login")).toBe(false);
        expect(esRutaInternaPermitida("/registro?redirect=/v/abc")).toBe(false);
        expect(esRutaInternaPermitida("")).toBe(false);
    });

    it("rechaza entradas demasiado largas", () => {
        const rutaLarga = "/v/" + "a".repeat(600);
        expect(esRutaInternaPermitida(rutaLarga)).toBe(false);
    });
});

describe("clave de la intención de postular", () => {
    const INTENCION = { vacanteId: 5, redirect: "/v/abc123" };

    beforeEach(() => {
        cookieStore.get.mockReset();
        cookieStore.set.mockReset();
        cookieStore.delete.mockReset();
        vi.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    it("RN-CTA-15 firma y lee la intención con POSTULAR_INTENT_SECRET", async () => {
        await crearIntencionPostular(INTENCION);
        const token = cookieStore.set.mock.calls[0][1];
        cookieStore.get.mockReturnValue({ value: token });
        await expect(leerIntencionPostular()).resolves.toEqual({ ...INTENCION, regresarAlCompletar: false, expiraEn: expect.any(Number) });
    });

    it("RN-CTA-16 la vacante guardada dura 24 horas", async () => {
        const antes = Math.floor(Date.now() / 1000);
        await crearIntencionPostular(INTENCION);
        const [, token, opciones] = cookieStore.set.mock.calls[0];
        expect(opciones).toMatchObject({ maxAge: 24 * 60 * 60, httpOnly: true, sameSite: "lax", path: "/" });
        const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
        expect(exp - antes).toBeGreaterThanOrEqual(24 * 60 * 60);
        expect(exp - antes).toBeLessThanOrEqual(24 * 60 * 60 + 2);
    });

    it("RN-CTA-16 recuerda la cuenta y si Joby debe regresarlo a la vacante al completar su perfil", async () => {
        await crearIntencionPostular({ ...INTENCION, regresarAlCompletar: true, usuarioId: 7 });
        cookieStore.get.mockReturnValue({ value: cookieStore.set.mock.calls[0][1] });
        await expect(leerIntencionPostular()).resolves.toMatchObject({ ...INTENCION, regresarAlCompletar: true, usuarioId: 7 });
    });

    it("RN-CTA-16 al cambiar la vacante guardada, las 24 horas no vuelven a empezar", async () => {
        const vence = Math.floor(Date.now() / 1000) + 3600;
        await crearIntencionPostular({ ...INTENCION, expiraEn: vence });
        const [, token, opciones] = cookieStore.set.mock.calls[0];
        expect(opciones.maxAge).toBeGreaterThan(3590);
        expect(opciones.maxAge).toBeLessThanOrEqual(3600);
        expect(JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).exp).toBe(vence);
    });

    it("RN-CTA-16 una vacante guardada ya vencida se borra en vez de renovarse", async () => {
        await crearIntencionPostular({ ...INTENCION, expiraEn: Math.floor(Date.now() / 1000) - 1 });
        expect(cookieStore.set).not.toHaveBeenCalled();
        expect(cookieStore.delete).toHaveBeenCalledWith("postular_intent");
    });

    it("RN-CTA-16 la vacante guardada de otra cuenta no vale; la de nadie, sí", () => {
        expect(intencionEsDe({ ...INTENCION, usuarioId: 7 }, 7)).toBe(true);
        expect(intencionEsDe({ ...INTENCION, usuarioId: 8 }, 7)).toBe(false);
        expect(intencionEsDe(INTENCION, 7)).toBe(true);
        expect(intencionEsDe(null, 7)).toBe(false);
    });

    it("RN-CTA-15 sin POSTULAR_INTENT_SECRET no usa SESSION_SECRET: falla y no guarda la cookie", async () => {
        expect(process.env.SESSION_SECRET).toBeTruthy();
        vi.stubEnv("POSTULAR_INTENT_SECRET", undefined);
        await expect(crearIntencionPostular(INTENCION)).rejects.toThrow(
            "Falta la variable de entorno POSTULAR_INTENT_SECRET",
        );
        expect(cookieStore.set).not.toHaveBeenCalled();
    });

    it("RN-CTA-15 sin POSTULAR_INTENT_SECRET la lectura falla en vez de tratar la cookie como inválida", async () => {
        cookieStore.get.mockReturnValue({ value: "cualquier-token" });
        vi.stubEnv("POSTULAR_INTENT_SECRET", undefined);
        await expect(leerIntencionPostular()).rejects.toThrow("POSTULAR_INTENT_SECRET");
    });

    it("RN-CTA-15 una intención firmada con SESSION_SECRET no es válida", async () => {
        const token = await new SignJWT(INTENCION)
            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt()
            .setExpirationTime("45m")
            .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
        cookieStore.get.mockReturnValue({ value: token });
        await expect(leerIntencionPostular()).resolves.toBeNull();
    });
});
