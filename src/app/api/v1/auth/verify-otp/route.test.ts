import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ registroDelAcceso: vi.fn(), comprobarCodigo: vi.fn(), reenviarCodigo: vi.fn(), firmar: vi.fn(), cuenta: vi.fn() }));

vi.mock("@/lib/session", () => ({ signSessionToken: mocks.firmar }));
vi.mock("@/lib/registro/accesoPendiente", () => ({ registroDelAcceso: mocks.registroDelAcceso }));
vi.mock("@/lib/registro/codigoVerificacion", () => ({ comprobarCodigo: mocks.comprobarCodigo, reenviarCodigo: mocks.reenviarCodigo }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.cuenta } } }));

import { POST as verificar } from "./route";
import { POST as reenviar } from "./reenviar/route";

const pendiente = { id: 3, correo: "ana@utchetumal.edu.mx", rol: "ESTUDIANTE", verifiedAt: null };

function peticion(cuerpo: unknown) {
    return new Request("http://localhost/api/v1/auth/verify-otp", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo),
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.registroDelAcceso.mockResolvedValue(pendiente);
    mocks.firmar.mockResolvedValue("token-de-sesion");
    mocks.cuenta.mockResolvedValue({
        correo: "ana@utchetumal.edu.mx", empresa: null,
        estudiante: {
            id: 30, nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null, matricula: "2300012345", periodo_academico: null,
            foto_perfil_url: null, estatus_academico: "EGRESADO", carrera: { id: 2, nombre: "Software" },
            universidad: { id: 1, nombre: "UT Chetumal", siglas: "UTCH", tipo_periodo: "SEMESTRAL" },
        },
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/v1/auth/verify-otp (HZ-93, RN-CTA-04)", () => {
    it("HZ-93 con solo el correo no revisa ningún código", async () => {
        const respuesta = await verificar(peticion({ email: "ana@utchetumal.edu.mx", otp: "123456" }));
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ error: "Inicia sesión para terminar de verificar tu correo." });
        expect(mocks.comprobarCodigo).not.toHaveBeenCalled();
    });

    it("HZ-93 con un token que no es de la app, pide iniciar sesión", async () => {
        mocks.registroDelAcceso.mockResolvedValue(null);
        const respuesta = await verificar(peticion({ tokenVerificacion: "otro", otp: "123456" }));
        expect(respuesta.status).toBe(401);
        expect(mocks.registroDelAcceso).toHaveBeenCalledWith("otro", "app");
        expect(mocks.comprobarCodigo).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 con el código agotado responde 429 y no da sesión", async () => {
        mocks.comprobarCodigo.mockResolvedValue({ ok: false, agotado: true, error: "El código dejó de servir después de 5 intentos. Pide uno nuevo." });
        const respuesta = await verificar(peticion({ tokenVerificacion: "t", otp: "000000" }));
        expect(respuesta.status).toBe(429);
        expect(mocks.firmar).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 con el código correcto da sesión", async () => {
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        const respuesta = await verificar(peticion({ tokenVerificacion: "t", otp: "123456" }));
        expect(respuesta.status).toBe(200);
        expect(await respuesta.json()).toMatchObject({ success: true, token: "token-de-sesion", rol: "ESTUDIANTE" });
        expect(mocks.comprobarCodigo).toHaveBeenCalledWith(pendiente, "123456");
    });

    it("f502330 la respuesta trae al usuario y sus datos académicos, como el inicio de sesión", async () => {
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        const cuerpo = await (await verificar(peticion({ tokenVerificacion: "t", otp: "123456" }))).json();
        expect(cuerpo.usuario).toMatchObject({
            id: 3, correo: "ana@utchetumal.edu.mx", nombre: "Ana Pérez",
            estudiante: { matricula: "2300012345", nombreCompleto: "Ana Pérez", periodo_academico_texto: null, estatus_academico: "EGRESADO" },
        });
    });

    it("f502330 con un código incorrecto no consulta la cuenta ni devuelve sus datos", async () => {
        mocks.comprobarCodigo.mockResolvedValue({ ok: false, error: "Código incorrecto" });
        const respuesta = await verificar(peticion({ tokenVerificacion: "t", otp: "000000" }));
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).not.toHaveProperty("usuario");
        expect(mocks.cuenta).not.toHaveBeenCalled();
    });
});

describe("POST /api/v1/auth/verify-otp/reenviar (HZ-93)", () => {
    it("HZ-93 con solo el correo no gasta los reenvíos de nadie", async () => {
        const respuesta = await reenviar(peticion({ email: "ana@utchetumal.edu.mx" }));
        expect(respuesta.status).toBe(400);
        expect(mocks.reenviarCodigo).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 con el token respeta la espera de reenvío", async () => {
        mocks.reenviarCodigo.mockResolvedValue({ ok: false, tiempo_restante: 30, error: "Debes esperar 30 segundos antes de solicitar otro código." });
        const respuesta = await reenviar(peticion({ tokenVerificacion: "t" }));
        expect(respuesta.status).toBe(429);
        expect(await respuesta.json()).toMatchObject({ tiempo_restante: 30 });
        expect(mocks.reenviarCodigo).toHaveBeenCalledWith(pendiente);
    });

    it("si otro reenvío se adelantó, responde 409: el código ya salió", async () => {
        mocks.reenviarCodigo.mockResolvedValue({ ok: false, yaEnviado: true, error: "Ya te enviamos un código nuevo. Revisa tu correo." });
        expect((await reenviar(peticion({ tokenVerificacion: "t" }))).status).toBe(409);
    });
});
