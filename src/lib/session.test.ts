import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), cookieGet: vi.fn(), headerGet: vi.fn() }));

vi.mock("next/headers", () => ({
    cookies: vi.fn(async () => ({ get: mocks.cookieGet })),
    headers: vi.fn(async () => ({ get: mocks.headerGet })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique, findUniqueOrThrow: mocks.findUniqueOrThrow } } }));

import { getSession, motivoSesionInvalida, signSessionToken, verifySessionToken } from "./session";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.findUniqueOrThrow.mockResolvedValue({ sesionVersion: 3 });
    mocks.findUnique.mockResolvedValue({ sesionVersion: 3, estadoCuenta: "ACTIVA" as const });
});
afterEach(() => {
    vi.unstubAllEnvs();
});

async function conCookie(userId = 7) {
    const token = await signSessionToken(userId);
    mocks.cookieGet.mockReturnValue({ value: token });
    return token;
}

describe("signSessionToken / verifySessionToken", () => {
    it("RN-CTA-15 firma y verifica la sesión con SESSION_SECRET", async () => {
        const token = await signSessionToken(7);
        await expect(verifySessionToken(token)).resolves.toEqual({ userId: 7, sv: 3 });
    });

    it.each([undefined, "", "  "])(
        "RN-CTA-15 no firma sesiones si SESSION_SECRET falta (%j): no hay clave de respaldo",
        async (valor) => {
            vi.stubEnv("SESSION_SECRET", valor);
            await expect(signSessionToken(1)).rejects.toThrow("Falta la variable de entorno SESSION_SECRET");
            expect(mocks.findUniqueOrThrow).not.toHaveBeenCalled();
        },
    );

    it("RN-CTA-15 sin SESSION_SECRET la verificación falla en vez de tratar el token como sesión nula", async () => {
        const token = await signSessionToken(1);
        vi.stubEnv("SESSION_SECRET", undefined);
        await expect(verifySessionToken(token)).rejects.toThrow("SESSION_SECRET");
    });

    it("RN-CTA-15 un token firmado con POSTULAR_INTENT_SECRET no es una sesión válida", async () => {
        const clave = new TextEncoder().encode(process.env.POSTULAR_INTENT_SECRET);
        const token = await new SignJWT({ userId: 1, sv: 0 })
            .setProtectedHeader({ alg: "HS256" })
            .setIssuedAt()
            .setExpirationTime("7d")
            .sign(clave);
        await expect(verifySessionToken(token)).resolves.toBeNull();
    });

    it("RN-CTA-17 un token sin versión de sesión (anterior a KAN-45) ya no sirve", async () => {
        const token = await new SignJWT({ userId: 7 })
            .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d")
            .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
        await expect(verifySessionToken(token)).resolves.toBeNull();
    });
});

describe("getSession revisa la cuenta en la base (RN-CTA-10, RN-CTA-17)", () => {
    it("RN-CTA-10 con la versión vigente y la cuenta activa, hay sesión", async () => {
        await conCookie();
        await expect(getSession()).resolves.toEqual({ userId: 7 });
        expect(mocks.findUnique).toHaveBeenCalledWith({ where: { id: 7 }, select: { sesionVersion: true, estadoCuenta: true } });
    });

    it("RN-CTA-10 si la escuela desactivó la cuenta, la sesión abierta deja de servir", async () => {
        await conCookie();
        mocks.findUnique.mockResolvedValue({ sesionVersion: 3, estadoCuenta: "DESACTIVADA" as const });
        await expect(getSession()).resolves.toBeNull();
        await expect(motivoSesionInvalida()).resolves.toBe("desactivada");
    });

    it("RN-CTA-17 si se cambió la contraseña (sube la versión), la sesión de otro dispositivo deja de servir", async () => {
        await conCookie();
        mocks.findUnique.mockResolvedValue({ sesionVersion: 4, estadoCuenta: "ACTIVA" as const });
        await expect(getSession()).resolves.toBeNull();
        await expect(motivoSesionInvalida()).resolves.toBe("cerrada");
    });

    it("RN-CTA-10 en la app (Bearer) aplica igual", async () => {
        const token = await signSessionToken(7);
        mocks.cookieGet.mockReturnValue(undefined);
        mocks.findUnique.mockResolvedValue({ sesionVersion: 3, estadoCuenta: "DESACTIVADA" as const });
        const peticion = new Request("http://localhost/api/v1/x", { headers: { authorization: `Bearer ${token}` } });
        await expect(getSession(peticion)).resolves.toBeNull();
    });

    it("sin cookie, o con una sesión vigente, no hay motivo que mostrar en el login", async () => {
        mocks.cookieGet.mockReturnValue(undefined);
        await expect(motivoSesionInvalida()).resolves.toBeNull();
        await conCookie();
        await expect(motivoSesionInvalida()).resolves.toBeNull();
    });
});
