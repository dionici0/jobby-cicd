import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ credenciales: vi.fn(), firmar: vi.fn(), firmarAcceso: vi.fn(), academico: vi.fn() }));

vi.mock("@/lib/session", () => ({ signSessionToken: mocks.firmar }));
vi.mock("@/lib/auth/credenciales", () => ({ comprobarCredenciales: mocks.credenciales }));
vi.mock("@/lib/registro/accesoPendiente", () => ({ firmarAcceso: mocks.firmarAcceso }));
vi.mock("@/lib/prisma", () => ({ prisma: { estudiante: { findUnique: mocks.academico } } }));

import { POST } from "./route";

const ANA = "ana@utchetumal.edu.mx";

function usuario(cambios: Record<string, unknown> = {}) {
    return {
        id: 3, correo: ANA, rol: "ESTUDIANTE", password_hash: "hash", verifiedAt: new Date("2026-10-01"), estadoCuenta: "ACTIVA" as const,
        deletedAt: null, scheduledDeletionAt: null, otpExpiresAt: null,
        estudiante: { id: 30, nombre: "Ana", apellidoPaterno: "Pérez" }, empresa: null, ...cambios,
    };
}

function peticion(cuerpo: unknown, ip = "198.51.100.4") {
    return new Request("http://localhost/api/v1/auth/login", {
        method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` }, body: JSON.stringify(cuerpo),
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario() });
    mocks.firmar.mockResolvedValue("token-de-prueba");
    mocks.academico.mockResolvedValue({
        id: 30, nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Can", matricula: "2300012345", periodo_academico: 3,
        foto_perfil_url: null, estatus_academico: "ACTIVO", carrera: { id: 2, nombre: "Software" },
        universidad: { id: 1, nombre: "Universidad Tecnológica de Chetumal", siglas: "UTCH", tipo_periodo: "CUATRIMESTRAL" },
    });
    mocks.firmarAcceso.mockResolvedValue("token-de-verificacion");
});

describe("POST /api/v1/auth/login (HZ-10)", () => {
    it.each(["Ana@utchetumal.edu.mx", " ANA@UTCHETUMAL.EDU.MX "])("RN-CTA-07 la app entra con %s igual que con el correo en minúsculas", async (correo) => {
        const respuesta = await POST(peticion({ email: correo, password: "Segura123", tipo: "estudiante" }));
        expect(respuesta.status).toBe(200);
        expect(await respuesta.json()).toMatchObject({ success: true, token: "token-de-prueba", usuario: { correo: ANA } });
        expect(mocks.credenciales).toHaveBeenCalledWith(ANA, "Segura123", "198.51.100.4");
    });

    it("rechaza un correo sin @", async () => {
        const respuesta = await POST(peticion({ email: "ana", password: "x" }));
        expect(respuesta.status).toBe(400);
        expect(mocks.credenciales).not.toHaveBeenCalled();
    });
});

describe("POST /api/v1/auth/login: las mismas reglas que la web (RN-CTA-08, RN-CTA-18)", () => {
    it("RN-ADM-02 un admin que todavía no crea su contraseña tampoco entra desde la app (DEC-048)", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ rol: "ADMIN", estadoCuenta: "PENDIENTE", verifiedAt: null }) });
        const respuesta = await POST(peticion({ email: ANA, password: "Segura123", tipo: "admin" }));
        expect(respuesta.status).toBe(403);
        expect(await respuesta.json()).toEqual({ error: "Primero crea tu contraseña con el enlace que te enviamos por correo." });
        expect(mocks.firmar).not.toHaveBeenCalled();
    });

    it("RN-CTA-08 HZ-84 rechaza un tipo de acceso desconocido", async () => {
        const respuesta = await POST(peticion({ email: ANA, password: "x", tipo: "superadmin" }));
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ error: "Acceso no válido." });
        expect(mocks.credenciales).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 DEC-075 con datos incorrectos responde 'Credenciales incorrectas.' sin importar el acceso", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "credenciales", error: "Credenciales incorrectas." });
        const respuesta = await POST(peticion({ email: ANA, password: "x", tipo: "empresa" }));
        expect(respuesta.status).toBe(401);
        expect(await respuesta.json()).toEqual({ error: "Credenciales incorrectas." });
    });

    it("RN-CTA-18 con el login bloqueado responde 429", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "bloqueo", error: "Demasiados intentos fallidos. Espera 15 minutos para volver a intentarlo." });
        expect((await POST(peticion({ email: ANA, password: "x" }))).status).toBe(429);
    });

    it("DEC-075 con la contraseña correcta en el acceso equivocado, muestra el aviso", async () => {
        const respuesta = await POST(peticion({ email: ANA, password: "Segura123", tipo: "empresa" }));
        expect(respuesta.status).toBe(403);
        expect(await respuesta.json()).toEqual({ error: "Este correo no está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?" });
    });

    it("HZ-93 una cuenta sin verificar recibe su token de verificación y no se tocan su código ni su espera", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: new Date("2020-01-01") }) });
        const respuesta = await POST(peticion({ email: ANA, password: "Segura123" }));
        expect(respuesta.status).toBe(403);
        expect(await respuesta.json()).toMatchObject({ requiereVerificacion: true, tokenVerificacion: "token-de-verificacion" });
        expect(mocks.firmarAcceso).toHaveBeenCalledWith(expect.objectContaining({ id: 3 }), "app");
        expect(mocks.firmar).not.toHaveBeenCalled();
    });
});

describe("POST /api/v1/auth/login · datos académicos (f502330)", () => {
    it("un estudiante recibe sus datos académicos al entrar", async () => {
        const cuerpo = await (await POST(peticion({ email: ANA, password: "Correcta1" }))).json();
        expect(cuerpo.usuario.estudiante).toEqual({
            id: 30, nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: "Can", nombreCompleto: "Ana Pérez Can",
            matricula: "2300012345", periodo_academico: 3, periodo_academico_texto: "3° cuatrimestre",
            carrera: { id: 2, nombre: "Software" },
            universidad: { id: 1, nombre: "Universidad Tecnológica de Chetumal", siglas: "UTCH", tipo_periodo: "CUATRIMESTRAL" },
            tieneFoto: false, estatus_academico: "ACTIVO",
        });
        expect(cuerpo.usuario.estudiante).not.toHaveProperty("foto_perfil_url");
        expect(mocks.academico).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 30 } }));
    });

    it.each([
        ["pendiente de verificar", { estadoCuenta: "PENDIENTE" as const, verifiedAt: null }],
        ["con la baja solicitada", { estadoCuenta: "BAJA_SOLICITADA" as const }],
        ["desactivada", { estadoCuenta: "DESACTIVADA" as const }],
    ])("una cuenta %s no recibe datos académicos", async (_caso, cambios) => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario(cambios) });
        mocks.firmarAcceso.mockResolvedValue("token-verificacion");
        expect((await POST(peticion({ email: ANA, password: "Correcta1" }))).status).toBe(403);
        expect(mocks.academico).not.toHaveBeenCalled();
    });

    it("una empresa entra sin datos académicos y sin consultar estudiantes", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ rol: "EMPRESA", estudiante: null, empresa: { nombre_comercial: "Acme" } }) });
        const cuerpo = await (await POST(peticion({ email: ANA, password: "Correcta1", tipo: "empresa" }))).json();
        expect(cuerpo.usuario).toMatchObject({ nombre: "Acme", estudiante: null });
        expect(mocks.academico).not.toHaveBeenCalled();
    });
});
