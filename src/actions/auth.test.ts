import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    credenciales: vi.fn(), updateUser: vi.fn(), updateManyUser: vi.fn(), createSession: vi.fn(), sendEmail: vi.fn(),
    obtener: vi.fn(), establecerAcceso: vi.fn(), borrarAcceso: vi.fn(),
    comprobarCodigo: vi.fn(), reenviarCodigo: vi.fn(), ip: vi.fn(), destinoTrasVerificar: vi.fn(),
    leerIntencion: vi.fn(), crearIntencion: vi.fn(), limpiarIntencion: vi.fn(), borrarCookie: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { user: { update: mocks.updateUser, updateMany: mocks.updateManyUser } } }));
vi.mock("@/lib/session", () => ({ createSession: mocks.createSession }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ delete: mocks.borrarCookie })) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/intentPostulacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/intentPostulacion")>()),
    leerIntencionPostular: mocks.leerIntencion, crearIntencionPostular: mocks.crearIntencion,
    limpiarIntencionPostular: mocks.limpiarIntencion,
}));
vi.mock("@/lib/postulaciones/regresoAVacante", () => ({ destinoTrasVerificar: mocks.destinoTrasVerificar }));
vi.mock("@/lib/auth/credenciales", () => ({ comprobarCredenciales: mocks.credenciales }));
vi.mock("@/lib/auth/conexion", () => ({ ipDeLaPeticion: mocks.ip }));
vi.mock("@/lib/registro/accesoPendiente", () => ({
    obtenerRegistroPendiente: mocks.obtener,
    establecerAccesoPendiente: mocks.establecerAcceso,
    borrarAccesoPendiente: mocks.borrarAcceso,
}));
vi.mock("@/lib/registro/codigoVerificacion", () => ({
    comprobarCodigo: mocks.comprobarCodigo,
    reenviarCodigo: mocks.reenviarCodigo,
}));

import * as auth from "./auth";

const ahora = new Date("2026-11-03T12:00:00Z");
const ANA = "ana@utchetumal.edu.mx";
const IP = "203.0.113.7";

function usuario(cambios: Record<string, unknown> = {}) {
    return {
        id: 3, correo: ANA, rol: "ESTUDIANTE", password_hash: "hash", verifiedAt: new Date("2026-10-01"), estadoCuenta: "ACTIVA" as const, sesionVersion: 2,
        deletedAt: null, scheduledDeletionAt: null, otpCode: null, otpExpiresAt: null,
        ultimo_reenvio_at: null, intentos_reenvio: 0, intentos_otp_fallidos: 0, estudiante: { id: 1 }, empresa: null, ...cambios,
    };
}

function formulario(campos: Record<string, string>) {
    const datos = new FormData();
    for (const [campo, valor] of Object.entries(campos)) datos.set(campo, valor);
    return datos;
}

function entrar(campos: Record<string, string>) {
    return auth.loginAction(formulario({ email: ANA, password: "Segura123", ...campos }));
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.ip.mockResolvedValue(IP);
    mocks.destinoTrasVerificar.mockResolvedValue(null);
    mocks.leerIntencion.mockResolvedValue(null);
    mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario() });
    mocks.updateUser.mockResolvedValue({});
    mocks.updateManyUser.mockResolvedValue({ count: 1 });
    mocks.sendEmail.mockResolvedValue({ success: true });
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("loginAction (HZ-10)", () => {
    it.each(["Ana@utchetumal.edu.mx", " ANA@UTChetumal.edu.mx "])("RN-CTA-07 %s entra igual que ana@utchetumal.edu.mx", async (correo) => {
        const resultado = await entrar({ email: correo, tipo: "estudiante" });
        expect(resultado).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.credenciales).toHaveBeenCalledWith(ANA, "Segura123", IP);
        expect(mocks.createSession).toHaveBeenCalledWith(3, 2);
    });

    it("sin correo pide llenar los campos", async () => {
        expect(await auth.loginAction(formulario({ password: "x" }))).toEqual({ error: "Por favor, llena todos los campos." });
        expect(mocks.credenciales).not.toHaveBeenCalled();
    });
});

describe("vacante guardada al entrar (RN-CTA-16)", () => {
    const VACANTE = "/perfil-publico-empresa/abc?vacante=xyz";

    // Lo que manda el inicio de sesión de la vacante («Iniciar Sesión para Postularte» o `/login?redirect=`)
    const DESDE_LA_VACANTE = "/v/xyz";

    it("RN-CTA-16 quien ya tenía cuenta y entra desde la vacante vuelve directo a ella, que pasa a ser de su cuenta", async () => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, regresarAlCompletar: false });
        expect(await entrar({ email: ANA, tipo: "estudiante", redirect: DESDE_LA_VACANTE }))
            .toEqual({ success: true, rol: "ESTUDIANTE", redirect: VACANTE });
        expect(mocks.crearIntencion).toHaveBeenCalledWith(expect.objectContaining({ vacanteId: 7, usuarioId: 3 }));
    });

    it.each([
        ["la portada o el menú (sin redirect)", {}],
        ["otra página que no es una vacante", { redirect: "/perfil" }],
    ])("HZ-134 entrar desde %s no regresa a la vacante guardada y la descarta", async (_desde, campos: Record<string, string>) => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE });
        expect(await entrar({ email: ANA, tipo: "estudiante", ...campos })).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.limpiarIntencion).toHaveBeenCalled();
        expect(mocks.crearIntencion).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 la vacante que guardó otra cuenta en este navegador no se usa y se borra", async () => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE, usuarioId: 8 });
        expect(await entrar({ email: ANA, tipo: "estudiante", redirect: DESDE_LA_VACANTE })).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.limpiarIntencion).toHaveBeenCalled();
        expect(mocks.crearIntencion).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 una empresa no usa la vacante guardada y la descarta", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ rol: "EMPRESA", estudiante: null, empresa: { id: 4 } }) });
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE });
        expect(await entrar({ tipo: "empresa", redirect: DESDE_LA_VACANTE })).toEqual({ success: true, rol: "EMPRESA" });
        expect(mocks.limpiarIntencion).toHaveBeenCalled();
    });

    describe("con la cuenta sin verificar", () => {
        beforeEach(() => {
            mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ verifiedAt: null, estadoCuenta: "PENDIENTE" as const }) });
            mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE });
        });

        it("RN-CTA-16 desde la vacante, la pantalla del código lleva a la vacante guardada", async () => {
            expect(await entrar({ tipo: "estudiante", redirect: DESDE_LA_VACANTE }))
                .toEqual({ redirect: `/verificar-correo?redirect=${encodeURIComponent(VACANTE)}` });
            expect(mocks.limpiarIntencion).not.toHaveBeenCalled();
        });

        it("RN-CTA-16 sin redirect (venció su acceso de 15 minutos o viene del correo) sigue con la vacante de su registro", async () => {
            expect(await entrar({ tipo: "estudiante" }))
                .toEqual({ redirect: `/verificar-correo?redirect=${encodeURIComponent(VACANTE)}` });
            expect(mocks.limpiarIntencion).not.toHaveBeenCalled();
        });
    });

    it.each(["logoutAction", "logoutAdminAction", "mobileLogoutAction"] as const)(
        "RN-CTA-16 %s borra la vacante guardada junto con la sesión", async (accion) => {
            await auth[accion]();
            expect(mocks.borrarCookie).toHaveBeenCalledWith("session");
            expect(mocks.limpiarIntencion).toHaveBeenCalled();
        });
});

describe("cada rol por su acceso (RN-CTA-08, DEC-075)", () => {
    it.each(["superadmin", "ADMIN", "otro"])("RN-CTA-08 HZ-84 rechaza el tipo de acceso desconocido %s", async (tipo) => {
        expect(await entrar({ tipo })).toEqual({ error: "Acceso no válido." });
        expect(mocks.credenciales).not.toHaveBeenCalled();
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("RN-CTA-08 sin tipo entra como estudiante, como hoy", async () => {
        expect(await entrar({})).toEqual({ success: true, rol: "ESTUDIANTE" });
    });

    it("RN-CTA-18 DEC-075 con un correo inexistente o una contraseña incorrecta, siempre 'Credenciales incorrectas.'", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "credenciales", error: "Credenciales incorrectas." });
        for (const tipo of ["estudiante", "empresa", "admin"]) {
            expect(await entrar({ tipo })).toEqual({ error: "Credenciales incorrectas." });
        }
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it.each([
        ["empresa", "ESTUDIANTE", "Este correo no está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?"],
        ["estudiante", "EMPRESA", "Este correo no está registrado como estudiante. ¿Intentaste iniciar sesión como empresa?"],
        ["admin", "ESTUDIANTE", "Este correo no tiene permisos de administrador."],
        ["estudiante", "ADMIN", "Este correo no está registrado como estudiante. ¿Intentaste iniciar sesión como empresa?"],
    ])("DEC-075 con la contraseña correcta en el acceso %s, una cuenta %s ve el aviso", async (tipo, rol, aviso) => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ rol }) });
        expect(await entrar({ tipo })).toEqual({ error: aviso });
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("RN-ADM-02 un admin que todavía no crea su contraseña con el enlace no entra (DEC-048)", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ rol: "ADMIN", estadoCuenta: "PENDIENTE", verifiedAt: null }) });
        expect(await entrar({ tipo: "admin" })).toEqual({ error: "Primero crea tu contraseña con el enlace que te enviamos por correo." });
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 con el login bloqueado responde el mensaje de espera y no crea sesión", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "bloqueo", error: "Demasiados intentos fallidos. Espera 15 minutos para volver a intentarlo." });
        expect(await entrar({ tipo: "estudiante" })).toEqual({ error: "Demasiados intentos fallidos. Espera 15 minutos para volver a intentarlo." });
        expect(mocks.createSession).not.toHaveBeenCalled();
    });
});

describe("cuenta desactivada (RN-CTA-10, RN-CTA-11)", () => {
    const AVISO = "Tu cuenta está desactivada. Si crees que es un error, comunícate con Vinculación de la UT Chetumal.";

    it("RN-CTA-10 con la contraseña correcta, una cuenta desactivada no entra y ve el aviso", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ estadoCuenta: "DESACTIVADA" as const }) });
        expect(await entrar({ tipo: "estudiante" })).toEqual({ error: AVISO });
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("RN-CTA-10 el aviso sale antes que el de acceso equivocado", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ estadoCuenta: "DESACTIVADA" as const, rol: "EMPRESA" }) });
        expect(await entrar({ tipo: "estudiante" })).toEqual({ error: AVISO });
    });

    it("RN-CTA-11 Reactivar cuenta no reactiva una cuenta que desactivó la escuela", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ estadoCuenta: "DESACTIVADA" as const }) });
        expect(await auth.reactivarCuentaAction(formulario({ email: ANA, password: "Segura123" }))).toEqual({ error: AVISO });
        expect(mocks.updateManyUser).not.toHaveBeenCalled();
        expect(mocks.createSession).not.toHaveBeenCalled();
    });
});

describe("login de una cuenta sin verificar (RN-CTA-04, HZ-06, HZ-95)", () => {
    it("HZ-06 con el código vencido ya no reinicia el código ni la espera de reenvío", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({
            verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpCode: "123456", otpExpiresAt: new Date("2026-11-03T11:00:00Z"),
            intentos_reenvio: 3, ultimo_reenvio_at: new Date("2026-11-03T10:45:00Z"),
        }) });
        expect(await entrar({ tipo: "estudiante" })).toEqual({ redirect: "/verificar-correo" });
        expect(mocks.updateUser).not.toHaveBeenCalled();
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("HZ-93 HZ-95 da acceso firmado a este navegador y la dirección no lleva el correo", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ verifiedAt: null, estadoCuenta: "PENDIENTE" as const }) });
        const resultado = await entrar({ tipo: "estudiante" });
        expect(mocks.establecerAcceso).toHaveBeenCalledWith(expect.objectContaining({ id: 3, correo: ANA }));
        expect(JSON.stringify(resultado)).not.toContain(encodeURIComponent(ANA));
    });
});

describe("pantalla del código sin acceso (HZ-93, HZ-94)", () => {
    it("HZ-93 verificar sin acceso al registro pide iniciar sesión y no revisa ningún código", async () => {
        mocks.obtener.mockResolvedValue(null);
        expect(await auth.verificarOTPAction("123456")).toEqual({
            error: "Inicia sesión para terminar de verificar tu correo.", sinAcceso: true,
        });
        expect(mocks.comprobarCodigo).not.toHaveBeenCalled();
    });

    it("HZ-93 reenviar sin acceso no gasta ningún reenvío", async () => {
        mocks.obtener.mockResolvedValue(null);
        expect(await auth.reenviarOTPAction()).toMatchObject({ sinAcceso: true });
        expect(mocks.reenviarCodigo).not.toHaveBeenCalled();
    });

    it("HZ-93 las acciones del código no aceptan un correo del navegador", () => {
        expect(auth.verificarOTPAction.length).toBe(1);
        expect(auth.reenviarOTPAction.length).toBe(0);
        expect(auth.prepararModificacionCorreoAction.length).toBe(0);
    });

    it("HZ-94 ya no existe la acción que respondía distinto según el correo", () => {
        expect(Object.keys(auth)).not.toContain("establecerCookieRegistroPendienteAction");
        expect(Object.keys(auth)).not.toContain("cancelarRegistroPendienteAction");
    });

    it("HZ-94 Modificar correo sin acceso no revela el rol de nadie", async () => {
        mocks.obtener.mockResolvedValue(null);
        expect(await auth.prepararModificacionCorreoAction()).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.borrarAcceso).toHaveBeenCalled();
    });

    it("RN-CTA-06 Modificar correo regresa al formulario de su rol sin borrar el registro anterior", async () => {
        mocks.obtener.mockResolvedValue(usuario({ rol: "EMPRESA", verifiedAt: null, estadoCuenta: "PENDIENTE" as const }));
        expect(await auth.prepararModificacionCorreoAction()).toEqual({ success: true, rol: "EMPRESA" });
        expect(mocks.updateUser).not.toHaveBeenCalled();
    });
});

describe("pantalla del código con acceso (RN-CTA-04)", () => {
    const pendiente = usuario({ verifiedAt: null, estadoCuenta: "PENDIENTE" as const, otpCode: "123456", otpExpiresAt: new Date("2026-11-03T12:10:00Z") });

    it("RN-CTA-04 un código correcto verifica, borra el acceso e inicia sesión", async () => {
        mocks.obtener.mockResolvedValue(pendiente);
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        expect(await auth.verificarOTPAction(" 123456 ")).toEqual({ success: true, rol: "ESTUDIANTE", redirect: null });
        expect(mocks.comprobarCodigo).toHaveBeenCalledWith(pendiente, "123456");
        expect(mocks.borrarAcceso).toHaveBeenCalled();
        expect(mocks.createSession).toHaveBeenCalledWith(3, 2);
    });

    it("RN-CTA-16 un estudiante con una vacante guardada va a donde decide el regreso a la vacante", async () => {
        mocks.obtener.mockResolvedValue(pendiente);
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        mocks.destinoTrasVerificar.mockResolvedValue("/perfil");
        expect(await auth.verificarOTPAction("123456")).toEqual({ success: true, rol: "ESTUDIANTE", redirect: "/perfil" });
        expect(mocks.destinoTrasVerificar).toHaveBeenCalledWith(3);
    });

    it("RN-CTA-16 si falla decidir el destino, la verificación igual sale bien y va al inicio", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.obtener.mockResolvedValue(pendiente);
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        mocks.destinoTrasVerificar.mockRejectedValue(new Error("base caída"));
        expect(await auth.verificarOTPAction("123456")).toEqual({ success: true, rol: "ESTUDIANTE", redirect: null });
        expect(mocks.createSession).toHaveBeenCalledWith(3, 2);
    });

    it("RN-CTA-16 una empresa no usa la vacante guardada", async () => {
        mocks.obtener.mockResolvedValue({ ...pendiente, rol: "EMPRESA", estudiante: null });
        mocks.comprobarCodigo.mockResolvedValue({ ok: true });
        expect(await auth.verificarOTPAction("123456")).toEqual({ success: true, rol: "EMPRESA", redirect: null });
        expect(mocks.destinoTrasVerificar).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 un código agotado no inicia sesión", async () => {
        mocks.obtener.mockResolvedValue(pendiente);
        mocks.comprobarCodigo.mockResolvedValue({ ok: false, agotado: true, error: "El código dejó de servir después de 5 intentos. Pide uno nuevo." });
        expect(await auth.verificarOTPAction("000000")).toMatchObject({ agotado: true });
        expect(mocks.createSession).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 reenviar respeta la espera y renueva el acceso del navegador", async () => {
        mocks.obtener.mockResolvedValue(pendiente);
        mocks.reenviarCodigo.mockResolvedValue({ ok: false, tiempo_restante: 42, error: "Debes esperar 42 segundos antes de solicitar otro código." });
        expect(await auth.reenviarOTPAction()).toEqual({
            error: "Debes esperar 42 segundos antes de solicitar otro código.", tiempo_restante: 42, bloqueado: undefined,
        });
        expect(mocks.reenviarCodigo).toHaveBeenCalledWith(pendiente);
        expect(mocks.establecerAcceso).toHaveBeenCalledWith(pendiente);
    });
});

describe("reactivar cuenta (RN-CTA-18, HZ-11)", () => {
    it("HZ-11 con un correo inexistente responde lo mismo que con una contraseña incorrecta", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "credenciales", error: "Credenciales incorrectas." });
        const resultado = await auth.reactivarCuentaAction(formulario({ email: " Nadie@Ejemplo.com ", password: "x" }));
        expect(resultado).toEqual({ error: "Credenciales incorrectas." });
        expect(mocks.credenciales).toHaveBeenCalledWith("nadie@ejemplo.com", "x", IP);
        expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-18 usa el mismo límite de intentos que el login", async () => {
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "bloqueo", error: "Demasiados intentos fallidos. Espera 3 minutos para volver a intentarlo." });
        expect(await auth.reactivarCuentaAction(formulario({ email: ANA, password: "x" }))).toEqual({
            error: "Demasiados intentos fallidos. Espera 3 minutos para volver a intentarlo.",
        });
    });

    it("con la contraseña correcta reactiva la cuenta suspendida", async () => {
        mocks.credenciales.mockResolvedValue({ ok: true, usuario: usuario({ deletedAt: new Date("2026-11-01"), estadoCuenta: "BAJA_SOLICITADA" as const }) });
        expect(await auth.reactivarCuentaAction(formulario({ email: ANA, password: "Segura123" }))).toEqual({ success: true, rol: "ESTUDIANTE" });
        expect(mocks.updateManyUser).toHaveBeenCalledWith({
            where: { id: 3, estadoCuenta: "BAJA_SOLICITADA" as const },
            data: { deletedAt: null, scheduledDeletionAt: null, estadoCuenta: "ACTIVA" as const, estadoCuentaAt: expect.any(Date) },
        });
        expect(mocks.createSession).toHaveBeenCalledWith(3, 2);
    });
});
