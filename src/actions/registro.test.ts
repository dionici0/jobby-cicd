import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatosRegistroEstudiante } from "@/lib/registro/esquemas";
import { AVISO_MATRICULA_PENDIENTE } from "@/lib/registro/registroPendiente";
import { NO_SE_ENVIO_CODIGO } from "@/lib/registro/codigoVerificacion";

const mocks = vi.hoisted(() => {
    const tx = {
        $queryRaw: vi.fn(),
        user: { findUnique: vi.fn(), deleteMany: vi.fn() },
        outboxEvento: { updateMany: vi.fn() },
        // RN-ADM-07: al liberar el registro vencido se limpia la bitácora de ese estudiante
        estudiante: { findUnique: vi.fn() },
        bitacoraAdmin: { updateMany: vi.fn() },
    };
    return {
        tx,
        findUser: vi.fn(), updateUser: vi.fn(), updateManyUser: vi.fn(), createUser: vi.fn(),
        findEstudiante: vi.fn(), findCarrera: vi.fn(), findUniversidad: vi.fn(),
        transaction: vi.fn(),
        sendEmail: vi.fn(), cookieSet: vi.fn(), cookieDelete: vi.fn(),
        hash: vi.fn(), credenciales: vi.fn(), establecerAcceso: vi.fn(),
        leerIntencion: vi.fn(), limpiarIntencion: vi.fn(),
    };
});

vi.mock("@/lib/prisma", () => ({ prisma: {
    user: { findUnique: mocks.findUser, update: mocks.updateUser, updateMany: mocks.updateManyUser, create: mocks.createUser },
    estudiante: { findUnique: mocks.findEstudiante },
    carrera: { findUnique: mocks.findCarrera },
    universidad: { findFirst: mocks.findUniversidad },
    $transaction: mocks.transaction,
} }));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/lib/session", () => ({ createSession: vi.fn() }));
vi.mock("bcryptjs", () => ({ default: { genSalt: vi.fn(async () => "sal"), hash: mocks.hash, compare: vi.fn() } }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ set: mocks.cookieSet, delete: mocks.cookieDelete })) }));
vi.mock("@/lib/intentPostulacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/intentPostulacion")>()),
    leerIntencionPostular: mocks.leerIntencion, limpiarIntencionPostular: mocks.limpiarIntencion,
}));
vi.mock("@/lib/auth/credenciales", () => ({ comprobarCredenciales: mocks.credenciales }));
vi.mock("@/lib/auth/conexion", () => ({ ipDeLaPeticion: vi.fn(async () => "203.0.113.7") }));
vi.mock("@/lib/registro/accesoPendiente", () => ({
    establecerAccesoPendiente: mocks.establecerAcceso,
}));

import { registrarEstudiante, verificarCorreoDisponibleRegistro } from "./registro";

const ahora = new Date("2026-11-03T12:00:00Z");
const vigente = new Date("2026-11-03T12:10:00Z");
const vencido = new Date("2026-11-03T11:50:00Z");
const DUENA = "duena@utchetumal.edu.mx";

function pendiente(cambios: Record<string, unknown> = {}) {
    return {
        id: 9, correo: DUENA, rol: "ESTUDIANTE", verifiedAt: null, estadoCuenta: "PENDIENTE" as const, password_hash: "hash-de-la-duena",
        otpCode: "111111", otpExpiresAt: vigente, ultimo_reenvio_at: new Date("2026-11-03T11:30:00Z"), intentos_reenvio: 0,
        intentos_otp_fallidos: 0, ...cambios,
    };
}

function datosEstudiante(cambios: Record<string, unknown> = {}) {
    return {
        correo: "nuevo@utchetumal.edu.mx", password: "OtraClave99", confirmPassword: "OtraClave99",
        nombre: "ana", apellidoPaterno: "pérez", matricula: "2300012345", matriculaConfirmacion: "2300012345", carreraId: "4",
        estatus_academico: "ACTIVO", periodo_academico: "3", aceptaTerminos: true, aceptaNotificacionesEmpleo: true,
        ...cambios,
    } as DatosRegistroEstudiante;
}

function correosEnviados() {
    return mocks.sendEmail.mock.calls.map(([correo]) => correo.to);
}

beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    mocks.transaction.mockImplementation(async (operacion: (cliente: typeof mocks.tx) => unknown) => operacion(mocks.tx));
    mocks.tx.$queryRaw.mockResolvedValue([]);
    mocks.tx.user.deleteMany.mockResolvedValue({ count: 1 });
    mocks.findUser.mockResolvedValue(null);
    mocks.leerIntencion.mockResolvedValue(null);
    mocks.findEstudiante.mockResolvedValue(null);
    mocks.findCarrera.mockResolvedValue({ id: 4 });
    mocks.findUniversidad.mockResolvedValue({ id: 1 });
    mocks.createUser.mockImplementation(async ({ data }: { data: { correo: string } }) => ({ id: 50, correo: data.correo }));
    mocks.updateManyUser.mockResolvedValue({ count: 1 });
    // Por defecto, quien vuelve a registrarse escribe la contraseña de la dueña
    mocks.credenciales.mockImplementation(async () => ({ ok: true, usuario: await mocks.findUser.mock.results.at(-1)?.value }));
    mocks.updateUser.mockResolvedValue({});
    mocks.sendEmail.mockResolvedValue({ success: true });
    mocks.hash.mockImplementation(async (password: string) => `hash:${password}`);
    vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("verificarCorreoDisponibleRegistro (paso 1 de la empresa)", () => {
    it.each(["negocio@gmail.com", "rh@acme.com", "contacto@hotelxcaret.com.mx"])(
        "RN-CTA-02 RN-EMP-02 deja continuar con %s",
        async (correo) => {
            expect(await verificarCorreoDisponibleRegistro(correo, "Clave1234")).toEqual({ disponible: true });
            expect(mocks.findUser).toHaveBeenCalledWith({ where: { correo } });
        },
    );

    it("RN-CTA-07 busca el correo sin espacios y en minúsculas", async () => {
        await verificarCorreoDisponibleRegistro("  Negocio@Gmail.COM ", "Clave1234");
        expect(mocks.findUser).toHaveBeenCalledWith({ where: { correo: "negocio@gmail.com" } });
    });

    it("RN-CTA-02 no avanza con un correo sin @", async () => {
        expect(await verificarCorreoDisponibleRegistro("negocio.gmail.com", "Clave1234")).toEqual({ disponible: false, error: "Correo inválido" });
        expect(mocks.findUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-02 no avanza con un correo ya registrado", async () => {
        mocks.findUser.mockResolvedValue({ ...pendiente(), correo: "negocio@gmail.com", verifiedAt: ahora, estadoCuenta: "ACTIVA" as const });
        expect(await verificarCorreoDisponibleRegistro("negocio@gmail.com", "Clave1234")).toEqual({
            disponible: false, error: "Este correo ya está registrado en Joby.",
        });
    });

    it("HZ-94 con un correo verificado también revisa la contraseña: tarda y cuenta igual que un pendiente", async () => {
        mocks.findUser.mockResolvedValue({ ...pendiente(), correo: "negocio@gmail.com", verifiedAt: ahora, estadoCuenta: "ACTIVA" as const });
        expect(await verificarCorreoDisponibleRegistro("negocio@gmail.com", "Clave1234")).toEqual({
            disponible: false, error: "Este correo ya está registrado en Joby.",
        });
        expect(mocks.credenciales).toHaveBeenCalledWith("negocio@gmail.com", "Clave1234", "203.0.113.7");
        expect(mocks.establecerAcceso).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 con el correo y la contraseña de un registro pendiente, lleva a su pantalla del código", async () => {
        mocks.findUser.mockResolvedValue(pendiente({ rol: "EMPRESA", correo: "rh@acme.com" }));
        expect(await verificarCorreoDisponibleRegistro("rh@acme.com", "Clave1234")).toEqual({
            disponible: false, redirect: "/verificar-correo?status=already_sent",
        });
        expect(mocks.credenciales).toHaveBeenCalledWith("rh@acme.com", "Clave1234", "203.0.113.7");
        expect(mocks.establecerAcceso).toHaveBeenCalledOnce();
    });

    it("HZ-93 con solo el correo de un registro pendiente, no reenvía su código ni da acceso", async () => {
        mocks.findUser.mockResolvedValue(pendiente({ rol: "EMPRESA", correo: "rh@acme.com", otpExpiresAt: vencido }));
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "credenciales", error: "Credenciales incorrectas." });
        expect(await verificarCorreoDisponibleRegistro("rh@acme.com", "OtraCualquiera")).toEqual({
            disponible: false, error: "Este correo ya está registrado en Joby.",
        });
        expect(mocks.updateManyUser).not.toHaveBeenCalled();
        expect(mocks.sendEmail).not.toHaveBeenCalled();
        expect(mocks.establecerAcceso).not.toHaveBeenCalled();
    });
});

describe("vacante guardada al registrarse (RN-CTA-16)", () => {
    const VACANTE = "/perfil-publico-empresa/abc?vacante=xyz";

    it("RN-CTA-16 quien llega al registro desde la vacante la conserva hasta la pantalla del código", async () => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE });
        const resultado = await registrarEstudiante(datosEstudiante(), VACANTE);
        expect(resultado).toEqual({ success: true, redirect: `/verificar-correo?redirect=${encodeURIComponent(VACANTE)}` });
        expect(mocks.limpiarIntencion).not.toHaveBeenCalled();
    });

    it("RN-CTA-16 quien se registra sin pasar por una vacante no hereda la que guardó otro visitante", async () => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: VACANTE });
        expect(await registrarEstudiante(datosEstudiante())).toEqual({ success: true, redirect: "/verificar-correo" });
        expect(mocks.limpiarIntencion).toHaveBeenCalled();
    });

    it("RN-CTA-16 la vacante guardada que ya es de otra cuenta no pasa a la cuenta nueva", async () => {
        mocks.leerIntencion.mockResolvedValue({ vacanteId: 7, redirect: "/perfil-publico-empresa/otra?vacante=1", usuarioId: 8 });
        const resultado = await registrarEstudiante(datosEstudiante(), VACANTE);
        expect(resultado).toEqual({ success: true, redirect: `/verificar-correo?redirect=${encodeURIComponent(VACANTE)}` });
        expect(mocks.limpiarIntencion).toHaveBeenCalled();
    });
});

describe("registrarEstudiante", () => {
    it("RN-CTA-01 rechaza ana@gmail.com sin tocar la base", async () => {
        const resultado = await registrarEstudiante(datosEstudiante({ correo: "ana@gmail.com" }));
        expect(resultado).toEqual({ success: false, error: expect.stringContaining("Debes usar tu correo institucional @utchetumal.edu.mx") });
        expect(mocks.findUser).not.toHaveBeenCalled();
        expect(mocks.createUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-07 crea la cuenta con el correo sin espacios y en minúsculas", async () => {
        const resultado = await registrarEstudiante(datosEstudiante({ correo: "  Nuevo@UTChetumal.edu.mx " }));
        expect(resultado).toEqual({ success: true, redirect: "/verificar-correo" });
        const { data } = mocks.createUser.mock.calls[0][0];
        expect(data).toMatchObject({ correo: "nuevo@utchetumal.edu.mx", password_hash: "hash:OtraClave99", rol: "ESTUDIANTE" });
        expect(data.estudiante.create).toMatchObject({
            nombre: "Ana", apellidoPaterno: "Pérez", matricula: "2300012345", estatus_academico: "ACTIVO",
            periodo_academico: 3, carreraId: 4, universidadId: 1,
        });
        expect(correosEnviados()).toEqual(["nuevo@utchetumal.edu.mx"]);
        // HZ-93/HZ-95: este navegador queda con acceso firmado. DEC-079 (HZ-97): el botón del correo lleva a
        // iniciar sesión y el correo dice qué hacer si no fuiste tú
        expect(mocks.establecerAcceso).toHaveBeenCalledWith({ id: 50, correo: "nuevo@utchetumal.edu.mx" });
        expect(mocks.sendEmail.mock.calls[0][0].buttonUrl).toMatch(/\/login\?aviso=verificar$/);
        expect(mocks.sendEmail.mock.calls[0][0].nota).toContain("Si no fuiste tú, ignora este correo.");
        expect(data).toMatchObject({ intentos_otp_fallidos: 0, otpCode: expect.stringMatching(/^\d{6}$/) });
        // RN-NOT-01 (KAN-29): el código va en su recuadro
        expect(mocks.sendEmail.mock.calls[0][0].codigo).toBe(data.otpCode);
    });

    it("HZ-96 si el código no sale, deshace el registro y lo dice, sin dar acceso a la pantalla del código", async () => {
        mocks.sendEmail.mockResolvedValue({ success: false, error: "ZeptoMail respondió 500: caído" });
        mocks.tx.user.findUnique.mockImplementation(async () => {
            const { data } = mocks.createUser.mock.calls[0][0];
            return { id: 50, estadoCuenta: "PENDIENTE", otpExpiresAt: data.otpExpiresAt, estudiante: { id: 7 }, empresa: null };
        });

        expect(await registrarEstudiante(datosEstudiante())).toEqual({ success: false, error: NO_SE_ENVIO_CODIGO });

        const { data } = mocks.createUser.mock.calls[0][0];
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: {
            id: 50, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: { equals: data.otpExpiresAt },
        } });
        expect(mocks.establecerAcceso).not.toHaveBeenCalled();
    });

    it.each([
        ["una contraseña de 1 carácter", { password: "a" }, "La contraseña debe tener al menos 8 caracteres"],
        ["una matrícula de 3 dígitos", { matricula: "123" }, "La matrícula debe tener exactamente 10 números"],
        ["el estatus INACTIVO", { estatus_academico: "INACTIVO" }, "Selecciona un estatus académico válido"],
        ["RN-CTA-20 una matrícula sin confirmar igual", { matriculaConfirmacion: "2300012399" }, "Las matrículas no coinciden"],
        ["ACTIVO sin cuatrimestre", { periodo_academico: undefined }, "Selecciona en qué cuatrimestre estás"],
        ["sin nombre", { nombre: "" }, "Tu nombre es requerido"],
        ["sin carrera", { carreraId: "" }, "Selecciona tu carrera"],
        ["sin aceptar los términos", { aceptaTerminos: false }, "Debes aceptar el Aviso de Privacidad"],
    ])("RN-CTA-07 con %s no crea nada y dice qué falta", async (_caso, cambio, mensaje) => {
        const resultado = await registrarEstudiante(datosEstudiante(cambio));
        expect(resultado.success).toBe(false);
        expect(resultado.error).toContain(mensaje);
        expect(mocks.findUser).not.toHaveBeenCalled();
        expect(mocks.createUser).not.toHaveBeenCalled();
        expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it("RN-CTA-07 rechaza una carrera que no existe", async () => {
        mocks.findCarrera.mockResolvedValue(null);
        expect(await registrarEstudiante(datosEstudiante({ carreraId: "999" }))).toEqual({ success: false, error: "Selecciona una carrera válida." });
        expect(mocks.findCarrera).toHaveBeenCalledWith({ where: { id: 999 }, select: { id: true } });
        expect(mocks.createUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-07 un egresado se guarda sin cuatrimestre", async () => {
        await registrarEstudiante(datosEstudiante({ estatus_academico: "EGRESADO", periodo_academico: "5" }));
        expect(mocks.createUser.mock.calls[0][0].data.estudiante.create).toMatchObject({ estatus_academico: "EGRESADO", periodo_academico: null });
    });

    it("RN-CTA-06 registrarse otra vez con el correo de un pendiente no cambia su contraseña ni sus datos", async () => {
        mocks.findUser.mockResolvedValue(pendiente());
        const resultado = await registrarEstudiante(datosEstudiante({ correo: DUENA, nombre: "Intrusa" }));
        expect(resultado).toEqual({ success: true, redirect: "/verificar-correo?status=already_sent" });
        expect(mocks.updateUser).not.toHaveBeenCalled();
        expect(mocks.createUser).not.toHaveBeenCalled();
        expect(mocks.hash).not.toHaveBeenCalled();
        expect(mocks.sendEmail).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 con el código vencido solo le pide un código nuevo al dueño, sin tocar su contraseña", async () => {
        mocks.findUser.mockResolvedValue(pendiente({ otpExpiresAt: vencido }));
        const resultado = await registrarEstudiante(datosEstudiante({ correo: DUENA }));
        expect(resultado).toEqual({ success: true, redirect: "/verificar-correo" });
        expect(mocks.updateUser).not.toHaveBeenCalled();
        expect(mocks.updateManyUser).toHaveBeenCalledOnce();
        expect(Object.keys(mocks.updateManyUser.mock.calls[0][0].data).sort()).toEqual(
            ["intentos_otp_fallidos", "intentos_reenvio", "otpCode", "otpExpiresAt", "ultimo_reenvio_at"],
        );
        expect(correosEnviados()).toEqual([DUENA]);
    });

    it("HZ-94 con el correo de una cuenta verificada revisa la contraseña y dice lo mismo que con un pendiente", async () => {
        mocks.findUser.mockResolvedValue(pendiente({ verifiedAt: ahora, estadoCuenta: "ACTIVA" as const }));
        expect(await registrarEstudiante(datosEstudiante({ correo: DUENA }))).toEqual({ success: false, error: "Este correo ya está registrado en Joby." });
        expect(mocks.credenciales).toHaveBeenCalledWith(DUENA, "OtraClave99", "203.0.113.7");
        expect(mocks.createUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 HZ-93 con otra contraseña, dice que el correo ya está registrado y no toca el registro", async () => {
        mocks.findUser.mockResolvedValue(pendiente({ otpExpiresAt: vencido }));
        mocks.credenciales.mockResolvedValue({ ok: false, motivo: "credenciales", error: "Credenciales incorrectas." });
        const resultado = await registrarEstudiante(datosEstudiante({ correo: DUENA }));
        expect(resultado).toEqual({ success: false, error: "Este correo ya está registrado en Joby." });
        expect(mocks.credenciales).toHaveBeenCalledWith(DUENA, "OtraClave99", "203.0.113.7");
        expect(mocks.updateManyUser).not.toHaveBeenCalled();
        expect(mocks.sendEmail).not.toHaveBeenCalled();
        expect(mocks.establecerAcceso).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 ignora correoAnterior: no borra el registro pendiente que indique", async () => {
        const resultado = await registrarEstudiante(datosEstudiante({ correoAnterior: DUENA }));
        expect(resultado.success).toBe(true);
        expect(mocks.findUser).toHaveBeenCalledTimes(1);
        expect(mocks.findUser).toHaveBeenCalledWith({ where: { correo: "nuevo@utchetumal.edu.mx" } });
        expect(mocks.transaction).not.toHaveBeenCalled();
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 DEC-074 con el código vigente, la matrícula de otro registro no continúa ni revela su correo", async () => {
        mocks.findEstudiante.mockResolvedValue({ matricula: "2300012345", usuario: pendiente() });
        const resultado = await registrarEstudiante(datosEstudiante());
        expect(resultado).toEqual({ success: false, error: AVISO_MATRICULA_PENDIENTE });
        expect(JSON.stringify(resultado)).not.toContain("duena");
        expect(mocks.sendEmail).not.toHaveBeenCalled();
        expect(mocks.updateUser).not.toHaveBeenCalled();
        expect(mocks.establecerAcceso).not.toHaveBeenCalled();
        expect(mocks.tx.user.deleteMany).not.toHaveBeenCalled();
        expect(mocks.createUser).not.toHaveBeenCalled();
    });

    it("RN-CTA-06 DEC-074 cuando vence su código, la matrícula se libera y el registro nuevo continúa", async () => {
        const anterior = pendiente({ otpExpiresAt: vencido });
        mocks.findEstudiante.mockResolvedValue({ matricula: "2300012345", usuario: anterior });
        mocks.tx.user.findUnique.mockResolvedValue(anterior);
        const resultado = await registrarEstudiante(datosEstudiante());
        expect(resultado).toEqual({ success: true, redirect: "/verificar-correo" });
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: {
            id: 9, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: { equals: vencido, lt: ahora },
        } });
        expect(mocks.createUser).toHaveBeenCalledOnce();
        expect(correosEnviados()).toEqual(["nuevo@utchetumal.edu.mx"]);
    });

    it("RN-CTA-06 DEC-074 un código borrado al vencer también libera la matrícula", async () => {
        const anterior = pendiente({ otpCode: null, otpExpiresAt: null });
        mocks.findEstudiante.mockResolvedValue({ matricula: "2300012345", usuario: anterior });
        mocks.tx.user.findUnique.mockResolvedValue(anterior);
        expect((await registrarEstudiante(datosEstudiante())).success).toBe(true);
        expect(mocks.tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: 9, estadoCuenta: "PENDIENTE" as const, otpExpiresAt: null } });
        expect(correosEnviados()).toEqual(["nuevo@utchetumal.edu.mx"]);
    });

    it("rechaza la matrícula de un alumno verificado", async () => {
        mocks.findEstudiante.mockResolvedValue({ matricula: "2300012345", usuario: pendiente({ verifiedAt: ahora, estadoCuenta: "ACTIVA" as const }) });
        expect(await registrarEstudiante(datosEstudiante())).toEqual({ success: false, error: "Esta matrícula ya está registrada por otro alumno." });
        expect(mocks.createUser).not.toHaveBeenCalled();
    });
});
