import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { huella } from "@/lib/auth/claves";

const mocks = vi.hoisted(() => ({
    orden: [] as string[],
    usuario: vi.fn(), usuarioTx: vi.fn(), usuarioUpdate: vi.fn(),
    pendiente: vi.fn(), pendienteTx: vi.fn(), pendienteCrear: vi.fn(), pendienteActualizar: vi.fn(), pendienteBorrar: vi.fn(),
    contador: vi.fn(), contadorBorrar: vi.fn(),
    empresaRuta: vi.fn(), empresaTx: vi.fn(), empresaUpdate: vi.fn(),
    outboxRedirigir: vi.fn(), outboxCrear: vi.fn(), tokenBorrar: vi.fn(), tokenUpsert: vi.fn(), bitacora: vi.fn(),
    correo: vi.fn(), reservar: vi.fn(), bloquear: vi.fn(), admin: vi.fn(),
}));

const tx = {
    $queryRaw: (sql: TemplateStringsArray, ...valores: unknown[]) => {
        mocks.orden.push(`raw:${sql.join("?").replace(/\s+/g, " ").trim()}:${valores.join(",")}`);
        return Promise.resolve([]);
    },
    user: {
        findUnique: (args: unknown) => mocks.usuarioTx(args),
        update: (args: unknown) => { mocks.orden.push("user.update"); return mocks.usuarioUpdate(args); },
    },
    empresa: { findUnique: mocks.empresaRuta, findUniqueOrThrow: mocks.empresaTx, update: mocks.empresaUpdate },
    cambioCorreoPendiente: { findUnique: mocks.pendienteTx, deleteMany: mocks.pendienteBorrar },
    outboxEvento: { updateMany: mocks.outboxRedirigir, create: mocks.outboxCrear },
    passwordResetToken: { deleteMany: mocks.tokenBorrar },
    bitacoraAdmin: { create: mocks.bitacora },
    admin: { findUnique: async () => ({ nombre: "Rosa", apellidoPaterno: "Díaz" }) },
} as unknown as Prisma.TransactionClient;

vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.usuario },
        cambioCorreoPendiente: {
            findUnique: mocks.pendiente, create: mocks.pendienteCrear, updateMany: mocks.pendienteActualizar,
        },
        contadorIntentos: { findUnique: mocks.contador, deleteMany: mocks.contadorBorrar },
        passwordResetToken: { upsert: mocks.tokenUpsert },
    },
}));
vi.mock("@/lib/mail", () => ({ sendEmail: mocks.correo }));
vi.mock("@/lib/auth/limiteIntentos", async (original) => ({
    ...(await original<typeof import("@/lib/auth/limiteIntentos")>()),
    reservarIntento: mocks.reservar,
    ponerBloqueo: mocks.bloquear,
}));
vi.mock("@/lib/postulaciones/transaccion", async (original) => ({
    ...(await original<typeof import("@/lib/postulaciones/transaccion")>()),
    ejecutarTransaccionSeleccion: (operacion: (t: Prisma.TransactionClient) => Promise<unknown>) => operacion(tx),
    bloquearCuentaActor: (...args: unknown[]) => { mocks.orden.push("admin"); return mocks.admin(...args); },
}));

import {
    ACCION_CORREO_CAMBIADO, AVISO_CODIGO_USADO, AVISO_CONTRASENA_INCORRECTA, AVISO_CORREO_EN_USO, AVISO_CUENTA_NO_ACTIVA,
    AVISO_CORREO_EN_REVISION, AVISO_MISMO_CORREO, AVISO_SIN_CAMBIO_PENDIENTE, cambiarCorreoPorAdmin, cambioCorreoEnCurso, cancelarCambioCorreo,
    confirmarCambioCorreo, reenviarCodigoCambio, solicitarCambioCorreo,
} from "./cambioCorreo";

const AHORA = new Date("2026-11-18T16:00:00Z");
const PASSWORD = "Contrasena-actual-1";
let passwordHash = "";

const empresa = {
    id: 19, usuarioId: 7, nombre_comercial: "Empresa Uno", nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null,
    cargo_contacto: "Reclutadora",
};
function cuenta(cambios: Record<string, unknown> = {}) {
    return {
        id: 7, correo: "anterior@empresa.test", password_hash: passwordHash, rol: "EMPRESA", estadoCuenta: "ACTIVA",
        empresa: { nombre_comercial: "Empresa Uno", estatus_verificacion: "APROBADA" }, cambioCorreoPendiente: null, ...cambios,
    };
}
function pendiente(cambios: Record<string, unknown> = {}) {
    return {
        usuarioId: 7, correoNuevo: "nuevo@empresa.test", codigoHash: huella("cambio-correo:codigo", "123456"),
        expiraAt: new Date(AHORA.getTime() + 10 * 60_000), intentosFallidos: 1, reenvios: 0,
        ultimoEnvioAt: new Date(AHORA.getTime() - 5 * 60_000), createdAt: AHORA, ...cambios,
    };
}
const CONFIRMACION = {
    codigo: "123456", nombre: "luis", apellidoPaterno: "gómez", apellidoMaterno: "", cargo: "gerente de talento", autorizado: true,
};

function codigoEnviado(): string {
    const mensaje: string = mocks.correo.mock.calls[0][0].message;
    return /\n\n(\d{6})\n\n/.exec(mensaje)?.[1] ?? "";
}

beforeEach(async () => {
    vi.clearAllMocks();
    mocks.orden.length = 0;
    passwordHash ||= await bcrypt.hash(PASSWORD, 4);
    mocks.usuario.mockImplementation(async (args: { where: { id?: number; correo?: string } }) => args.where.id ? cuenta() : null);
    mocks.contador.mockResolvedValue(null);
    mocks.reservar.mockResolvedValue(1);
    mocks.pendienteCrear.mockResolvedValue({});
    mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
    mocks.correo.mockResolvedValue({ success: true });
    mocks.usuarioTx.mockImplementation(async (args: { where: { id?: number; correo?: string } }) =>
        args.where.id ? { id: 7, correo: "anterior@empresa.test", rol: "EMPRESA", estadoCuenta: "ACTIVA", sesionVersion: 3, empresa: { id: 19 } } : null);
    mocks.empresaRuta.mockResolvedValue({ usuarioId: 7 });
    mocks.empresaTx.mockResolvedValue(empresa);
    mocks.usuarioUpdate.mockResolvedValue({});
    mocks.bitacora.mockResolvedValue({ id: 501 });
    mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: { id: 20, esSuperAdmin: false } });
    mocks.tokenUpsert.mockResolvedValue({});
});

describe("solicitarCambioCorreo (RN-EMP-16, DEC-018)", () => {
    it("RN-EMP-16 con la contraseña correcta envía un código de 6 dígitos al correo nuevo y guarda solo su huella", async () => {
        expect(await solicitarCambioCorreo(7, { correoNuevo: " Nuevo@Empresa.test ", password: PASSWORD }, AHORA))
            .toEqual({ ok: true, correoNuevo: "nuevo@empresa.test" });

        const codigo = codigoEnviado();
        expect(codigo).toMatch(/^\d{6}$/);
        expect(mocks.correo).toHaveBeenCalledWith(expect.objectContaining({ to: "nuevo@empresa.test", subject: "Tu código para cambiar el correo - Joby" }));
        const guardado = mocks.pendienteCrear.mock.calls[0][0].data;
        expect(guardado).toMatchObject({
            usuarioId: 7, correoNuevo: "nuevo@empresa.test", intentosFallidos: 0, reenvios: 0, ultimoEnvioAt: AHORA,
            // RN-CTA-04: vence a los 15 minutos
            expiraAt: new Date(AHORA.getTime() + 15 * 60_000),
            codigoHash: huella("cambio-correo:codigo", codigo),
        });
        expect(JSON.stringify(guardado)).not.toContain(codigo);
        expect(mocks.contadorBorrar).toHaveBeenCalledWith({ where: { clave: "cambio-correo:7" } });
    });

    it("RN-EMP-16 con la contraseña equivocada no envía nada ni revela si el correo existe", async () => {
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) => args.where.id ? cuenta() : { id: 99 });
        expect(await solicitarCambioCorreo(7, { correoNuevo: "ocupado@empresa.test", password: "otra" }, AHORA))
            .toEqual({ ok: false, error: AVISO_CONTRASENA_INCORRECTA });
        expect(mocks.correo).not.toHaveBeenCalled();
        expect(mocks.pendienteCrear).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 la contraseña tiene el límite del login: el intento 11 en 15 minutos bloquea sin comparar", async () => {
        const comparar = vi.spyOn(bcrypt, "compare");
        mocks.reservar.mockResolvedValue(11);
        const resultado = await solicitarCambioCorreo(7, { correoNuevo: "nuevo@empresa.test", password: PASSWORD }, AHORA);
        expect(resultado).toMatchObject({ ok: false, error: expect.stringContaining("Demasiados intentos con la contraseña") });
        expect(mocks.bloquear).toHaveBeenCalledOnce();
        expect(comparar).not.toHaveBeenCalled();

        mocks.contador.mockResolvedValue({ bloqueadoHasta: new Date(AHORA.getTime() + 10 * 60_000) });
        expect(await solicitarCambioCorreo(7, { correoNuevo: "nuevo@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: "Demasiados intentos con la contraseña. Intenta de nuevo en 10 minutos." });
        comparar.mockRestore();
    });

    it("RN-EMP-16 rechaza el mismo correo, un correo inválido y uno que ya usa otra cuenta", async () => {
        expect(await solicitarCambioCorreo(7, { correoNuevo: "anterior@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: AVISO_MISMO_CORREO });
        expect(await solicitarCambioCorreo(7, { correoNuevo: "no-es-correo", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: "Correo inválido" });
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) => args.where.id ? cuenta() : { id: 99 });
        expect(await solicitarCambioCorreo(7, { correoNuevo: "ocupado@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: AVISO_CORREO_EN_USO });
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-EMP-13 en revisión la empresa no cambia su correo: lo hace la escuela (PM, 2026-11-19)", async () => {
        const enRevision = cuenta({ empresa: { nombre_comercial: "Empresa Uno", estatus_verificacion: "PENDIENTE" }, cambioCorreoPendiente: pendiente() });
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) => args.where.id ? enRevision : null);
        expect(await solicitarCambioCorreo(7, { correoNuevo: "nuevo@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: AVISO_CORREO_EN_REVISION });
        expect(await reenviarCodigoCambio(7, AHORA)).toEqual({ ok: false, error: AVISO_CORREO_EN_REVISION });
        expect(mocks.reservar).not.toHaveBeenCalled();
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 una cuenta que no es una empresa activa no pide códigos", async () => {
        mocks.usuario.mockResolvedValue(cuenta({ estadoCuenta: "DESACTIVADA" }));
        expect(await solicitarCambioCorreo(7, { correoNuevo: "nuevo@empresa.test", password: PASSWORD }, AHORA))
            .toMatchObject({ ok: false });
        expect(mocks.reservar).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 respeta la espera de reenvío aunque cambie el correo nuevo (DEC-078)", async () => {
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? cuenta({ cambioCorreoPendiente: pendiente({ ultimoEnvioAt: new Date(AHORA.getTime() - 20_000) }) }) : null);
        expect(await solicitarCambioCorreo(7, { correoNuevo: "otro@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, tiempoRestante: 40, error: "Debes esperar 40 segundos antes de pedir otro código." });
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 pasada la espera, el siguiente código sube la escalera solo si nadie envió otro mientras tanto", async () => {
        const anterior = pendiente({ reenvios: 1, ultimoEnvioAt: new Date(AHORA.getTime() - 6 * 60_000) });
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? cuenta({ cambioCorreoPendiente: anterior }) : null);
        expect(await solicitarCambioCorreo(7, { correoNuevo: "otro@empresa.test", password: PASSWORD }, AHORA)).toMatchObject({ ok: true });
        expect(mocks.pendienteActualizar).toHaveBeenCalledWith({
            where: { usuarioId: 7, reenvios: 1, ultimoEnvioAt: anterior.ultimoEnvioAt },
            data: expect.objectContaining({ correoNuevo: "otro@empresa.test", reenvios: { increment: 1 }, intentosFallidos: 0 }),
        });

        mocks.correo.mockClear();
        mocks.pendienteActualizar.mockResolvedValue({ count: 0 });
        expect(await solicitarCambioCorreo(7, { correoNuevo: "otro@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: "Ya te enviamos un código. Revisa tu correo." });
        expect(mocks.correo).not.toHaveBeenCalled();
    });

    it("DEC-078 tras el cuarto reenvío espera 24 horas y después la escalera vuelve a empezar", async () => {
        const agotado = pendiente({ reenvios: 4, ultimoEnvioAt: new Date(AHORA.getTime() - 60 * 60_000) });
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? cuenta({ cambioCorreoPendiente: agotado }) : null);
        expect(await reenviarCodigoCambio(7, AHORA)).toMatchObject({ ok: false, error: "Ya pediste varios códigos seguidos. Podrás pedir otro en 23 horas." });

        const despues = new Date(AHORA.getTime() + 24 * 3_600_000);
        expect(await reenviarCodigoCambio(7, despues)).toMatchObject({ ok: true });
        expect(mocks.pendienteActualizar.mock.calls[0][0].data.reenvios).toBe(0);
    });

    it("si el correo no sale, lo dice y la espera corre igual", async () => {
        mocks.correo.mockResolvedValue({ success: false, error: "fallo" });
        vi.spyOn(console, "error").mockImplementation(() => {});
        expect(await solicitarCambioCorreo(7, { correoNuevo: "nuevo@empresa.test", password: PASSWORD }, AHORA))
            .toEqual({ ok: false, error: "No se pudo enviar el correo. Intenta de nuevo en unos minutos." });
        expect(mocks.pendienteCrear).toHaveBeenCalledOnce();
    });
});

describe("reenviar, cancelar y cambio en curso (RN-EMP-16)", () => {
    it("RN-EMP-16 sin un cambio en curso, o cancelado, no reenvía", async () => {
        expect(await reenviarCodigoCambio(7, AHORA)).toEqual({ ok: false, error: AVISO_SIN_CAMBIO_PENDIENTE });
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? cuenta({ cambioCorreoPendiente: pendiente({ codigoHash: "" }) }) : null);
        expect(await reenviarCodigoCambio(7, AHORA)).toEqual({ ok: false, error: AVISO_SIN_CAMBIO_PENDIENTE });
    });

    it("RN-EMP-16 reenvía al mismo correo nuevo sin volver a pedir la contraseña", async () => {
        mocks.usuario.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? cuenta({ cambioCorreoPendiente: pendiente({ ultimoEnvioAt: new Date(AHORA.getTime() - 2 * 60_000) }) }) : null);
        expect(await reenviarCodigoCambio(7, AHORA)).toEqual({ ok: true, correoNuevo: "nuevo@empresa.test" });
        expect(mocks.reservar).not.toHaveBeenCalled();
        expect(mocks.correo).toHaveBeenCalledWith(expect.objectContaining({ to: "nuevo@empresa.test" }));
    });

    it("cancelar deja el renglón sin código, pero conserva la escalera", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        await cancelarCambioCorreo(7, AHORA);
        expect(mocks.pendienteActualizar).toHaveBeenCalledWith({
            where: { usuarioId: 7, codigoHash: { not: "" } }, data: { codigoHash: "", expiraAt: AHORA },
        });
    });

    it("el cambio en curso dice si el código venció o se agotó; uno cancelado o de hace 48 horas no cuenta", async () => {
        mocks.pendiente.mockResolvedValue(pendiente({ expiraAt: new Date(AHORA.getTime() - 1000), intentosFallidos: 5 }));
        expect(await cambioCorreoEnCurso(7, AHORA)).toMatchObject({ correoNuevo: "nuevo@empresa.test", vencido: true, agotado: true });
        mocks.pendiente.mockResolvedValue(pendiente({ codigoHash: "" }));
        expect(await cambioCorreoEnCurso(7, AHORA)).toBeNull();
        mocks.pendiente.mockResolvedValue(pendiente({ ultimoEnvioAt: new Date(AHORA.getTime() - 48 * 3_600_000) }));
        expect(await cambioCorreoEnCurso(7, AHORA)).toBeNull();
    });
});

describe("confirmarCambioCorreo (RN-EMP-16, DEC-018)", () => {
    beforeEach(() => {
        mocks.pendiente.mockResolvedValue(pendiente());
        mocks.pendienteTx.mockResolvedValue(pendiente());
    });

    it("RN-EMP-16 exige el código de 6 dígitos y la declaración de la persona nueva", async () => {
        expect(await confirmarCambioCorreo(7, { ...CONFIRMACION, codigo: "12" }, AHORA))
            .toEqual({ ok: false, error: "Escribe el código de 6 dígitos." });
        expect(await confirmarCambioCorreo(7, { ...CONFIRMACION, autorizado: false }, AHORA))
            .toEqual({ ok: false, error: "Confirma que estás autorizado por la empresa para gestionar su cuenta." });
        expect(await confirmarCambioCorreo(7, { ...CONFIRMACION, cargo: " " }, AHORA))
            .toEqual({ ok: false, error: "Escribe el cargo de la persona responsable." });
        expect(mocks.pendienteActualizar).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 cuenta el intento antes de comparar y dice cuántos quedan", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        mocks.pendiente.mockResolvedValue(pendiente({ intentosFallidos: 2 }));
        expect(await confirmarCambioCorreo(7, { ...CONFIRMACION, codigo: "654321" }, AHORA))
            .toEqual({ ok: false, incorrecto: true, error: "El código no es correcto. Te quedan 3 intentos." });
        expect(mocks.pendienteActualizar).toHaveBeenCalledWith({
            where: { usuarioId: 7, codigoHash: { not: "" }, intentosFallidos: { lt: 5 }, expiraAt: { gt: AHORA } },
            data: { intentosFallidos: { increment: 1 } },
        });
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-CTA-04 al quinto error, o vencido, el código deja de servir aunque sea el correcto", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 0 });
        mocks.pendiente.mockResolvedValue(pendiente({ intentosFallidos: 5 }));
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toMatchObject({ ok: false, agotado: true });
        mocks.pendiente.mockResolvedValue(pendiente({ expiraAt: AHORA }));
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toMatchObject({ ok: false, vencido: true });
        mocks.pendiente.mockResolvedValue(null);
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toEqual({ ok: false, error: AVISO_SIN_CAMBIO_PENDIENTE });
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 con el código correcto cambia el correo, cierra las sesiones, redirige la cola y avisa al anterior", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA))
            .toEqual({ ok: true, correoNuevo: "nuevo@empresa.test", enlaceEnviado: true });

        // La cuenta, luego la Empresa, luego el renglón: el orden de la desactivación
        expect(mocks.orden.filter((paso) => paso.startsWith("raw:"))).toEqual([
            'raw:SELECT id FROM "User" WHERE id = ? FOR UPDATE:7',
            'raw:SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE:19',
            'raw:SELECT "usuarioId" FROM "CambioCorreoPendiente" WHERE "usuarioId" = ? FOR UPDATE:7',
        ]);
        // PM, 2026-11-18: la contraseña anterior deja de servir, aunque el cambio lo haga la persona que se va
        const actualizacion = mocks.usuarioUpdate.mock.calls[0][0];
        expect(actualizacion).toMatchObject({ where: { id: 7 }, data: { correo: "nuevo@empresa.test", sesionVersion: 4 } });
        expect(await bcrypt.compare(PASSWORD, actualizacion.data.password_hash)).toBe(false);
        expect(mocks.empresaUpdate).toHaveBeenCalledWith({
            where: { id: 19 },
            data: {
                nombre: "Luis", apellidoPaterno: "Gómez", apellidoMaterno: null, cargo_contacto: "Gerente De Talento",
                contactoAutorizado: true, contactoAutorizadoAt: AHORA,
            },
        });
        expect(mocks.outboxRedirigir).toHaveBeenCalledWith({
            where: { destinatarioEmail: "anterior@empresa.test", estado: "PENDIENTE" }, data: { destinatarioEmail: "nuevo@empresa.test" },
        });
        expect(mocks.tokenBorrar).toHaveBeenCalledWith({ where: { email: "anterior@empresa.test" } });
        expect(mocks.pendienteBorrar).toHaveBeenCalledWith({ where: { usuarioId: 7 } });
        expect(mocks.bitacora).toHaveBeenCalledWith({
            data: {
                actorTipo: "EMPRESA", adminId: null, actorNombre: null, accion: ACCION_CORREO_CAMBIADO, objetivoTipo: "EMPRESA", objetivoId: 19, motivo: null,
                antes: { correo: "anterior@empresa.test", contacto: { nombre: "Ana", apellidoPaterno: "Pérez", apellidoMaterno: null, cargo: "Reclutadora" } },
                despues: { correo: "nuevo@empresa.test", contacto: { nombre: "Luis", apellidoPaterno: "Gómez", apellidoMaterno: null, cargo: "Gerente De Talento" } },
            },
        });
        const aviso = mocks.outboxCrear.mock.calls[0][0].data;
        expect(aviso).toMatchObject({ destinatarioEmail: "anterior@empresa.test", claveDeduplicacion: "correo-cambiado:501", estado: "PENDIENTE" });
        expect(aviso.mensaje).toContain("Se cambió el correo de acceso de la cuenta de «Empresa Uno»");
        expect(aviso.mensaje).not.toContain("nuevo@empresa.test");

        // El enlace para crear la contraseña va al correo nuevo, al momento
        expect(mocks.tokenUpsert).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "nuevo@empresa.test" } }));
        const enlace = mocks.correo.mock.calls.at(-1)?.[0];
        expect(enlace).toMatchObject({ to: "nuevo@empresa.test", subject: "Crea tu contraseña de Joby" });
        expect(enlace.message).toContain("Hola Luis,\n\nConfirmaste este correo como el acceso de la cuenta de la empresa «Empresa Uno»");
        expect(enlace.buttonUrl).toMatch(/\/recuperar-contrasena\/confirmar\?token=[0-9a-f]{64}$/);
    });

    it("RN-EMP-16 si otro código o una confirmación ganaron, no cambia nada", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        mocks.pendienteTx.mockResolvedValue(pendiente({ codigoHash: huella("cambio-correo:codigo", "999999") }));
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toEqual({ ok: false, error: AVISO_CODIGO_USADO });
        mocks.pendienteTx.mockResolvedValue(null);
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toEqual({ ok: false, error: AVISO_CODIGO_USADO });
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-EMP-13 si la empresa envió su solicitud entre pedir el código y confirmarlo, no cambia nada", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        mocks.empresaTx.mockResolvedValue({ ...empresa, estatus_verificacion: "PENDIENTE" });
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toEqual({ ok: false, error: AVISO_CORREO_EN_REVISION });
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 si otra cuenta tomó el correo nuevo mientras tanto, responde que está en uso", async () => {
        mocks.pendienteActualizar.mockResolvedValue({ count: 1 });
        mocks.usuarioUpdate.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("único", { code: "P2002", clientVersion: "6" }));
        expect(await confirmarCambioCorreo(7, CONFIRMACION, AHORA)).toEqual({ ok: false, error: AVISO_CORREO_EN_USO });
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});

describe("cambiarCorreoPorAdmin (RN-EMP-16, DEC-045)", () => {
    const DATOS = {
        correoNuevo: "rh@empresa.test", nombre: "marta", apellidoPaterno: "ruiz", cargo: "directora", motivo: "El reclutador dejó la empresa",
        confirmado: true,
    };

    it("RN-EMP-16 exige el motivo y la confirmación con la empresa por otro medio", async () => {
        await expect(cambiarCorreoPorAdmin(2, 19, { ...DATOS, motivo: " " }, AHORA)).rejects.toThrow("Escribe el motivo del cambio.");
        await expect(cambiarCorreoPorAdmin(2, 19, { ...DATOS, confirmado: false }, AHORA))
            .rejects.toThrow("Confirma que hablaste con la empresa por un medio distinto de este correo.");
        expect(mocks.admin).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 sin el permiso no cambia nada", async () => {
        mocks.admin.mockResolvedValue({ id: 2, rol: "ADMIN", admin: null });
        await expect(cambiarCorreoPorAdmin(2, 19, DATOS, AHORA)).rejects.toThrow("No tienes permisos");
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 solo en una cuenta activa, y no a un correo en uso", async () => {
        mocks.usuarioTx.mockResolvedValueOnce({ id: 7, correo: "anterior@empresa.test", rol: "EMPRESA", estadoCuenta: "DESACTIVADA", sesionVersion: 3 });
        await expect(cambiarCorreoPorAdmin(2, 19, DATOS, AHORA)).rejects.toThrow(AVISO_CUENTA_NO_ACTIVA);
        mocks.usuarioTx.mockImplementation(async (args: { where: { id?: number } }) =>
            args.where.id ? { id: 7, correo: "anterior@empresa.test", rol: "EMPRESA", estadoCuenta: "ACTIVA", sesionVersion: 3 } : { id: 50 });
        await expect(cambiarCorreoPorAdmin(2, 19, DATOS, AHORA)).rejects.toThrow(AVISO_CORREO_EN_USO);
        expect(mocks.usuarioUpdate).not.toHaveBeenCalled();
    });

    it("RN-EMP-16 cambia el correo, invalida la contraseña, registra el motivo y envía el enlace para crear la contraseña", async () => {
        expect(await cambiarCorreoPorAdmin(2, 19, DATOS, AHORA)).toEqual({ correoNuevo: "rh@empresa.test", enlaceEnviado: true });

        // Admin, luego la cuenta de la empresa, luego su Empresa
        expect(mocks.orden.slice(0, 3)).toEqual([
            "admin", 'raw:SELECT id FROM "User" WHERE id = ? FOR UPDATE:7', 'raw:SELECT id FROM "Empresa" WHERE id = ? FOR UPDATE:19',
        ]);
        const actualizacion = mocks.usuarioUpdate.mock.calls[0][0];
        expect(actualizacion.data).toMatchObject({ correo: "rh@empresa.test", sesionVersion: 4 });
        expect(await bcrypt.compare(PASSWORD, actualizacion.data.password_hash)).toBe(false);
        expect(mocks.bitacora.mock.calls[0][0].data).toMatchObject({ actorTipo: "ADMIN", adminId: 20, actorNombre: "Rosa Díaz", motivo: "El reclutador dejó la empresa" });
        expect(mocks.outboxCrear.mock.calls[0][0].data.mensaje).toContain("La escuela cambió el correo de acceso");

        expect(mocks.tokenUpsert).toHaveBeenCalledWith(expect.objectContaining({ where: { email: "rh@empresa.test" } }));
        const enlace = mocks.correo.mock.calls[0][0];
        expect(enlace).toMatchObject({ to: "rh@empresa.test", subject: "Crea tu contraseña de Joby", buttonText: "Crear mi contraseña" });
        expect(enlace.buttonUrl).toMatch(/\/recuperar-contrasena\/confirmar\?token=[0-9a-f]{64}$/);
        expect(enlace.message).toContain("Hola Marta,\n\nLa UT Chetumal registró este correo");
    });

    it("si el enlace no sale, el cambio queda y se avisa", async () => {
        mocks.correo.mockResolvedValue({ success: false, error: "fallo" });
        vi.spyOn(console, "error").mockImplementation(() => {});
        expect(await cambiarCorreoPorAdmin(2, 19, DATOS, AHORA)).toEqual({ correoNuevo: "rh@empresa.test", enlaceEnviado: false });
        expect(mocks.usuarioUpdate).toHaveBeenCalledOnce();
    });
});
