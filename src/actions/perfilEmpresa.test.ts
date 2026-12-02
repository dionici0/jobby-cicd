import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentoVerificacionEmpresa, Empresa, EstatusEmpresa, Prisma } from "@prisma/client";
import type { getSession } from "@/lib/session";
import type { validarImagenSegura, validarPdfSeguro } from "@/lib/fileSecurity";
import type { guardarArchivo, eliminarArchivo } from "@/lib/uploadService";
import type { revalidatePath } from "next/cache";
import type { UsuarioAutenticado } from "@/lib/auth/requireUser";
import { encodeId } from "@/lib/hash";

type ActualizarEmpresa = (args: Prisma.EmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
type ActualizarDocumentos = (args: Prisma.DocumentoVerificacionEmpresaUpdateManyArgs) => Promise<Prisma.BatchPayload>;
type GuardarDocumento = (args: Prisma.DocumentoVerificacionEmpresaUpsertArgs) => Promise<DocumentoVerificacionEmpresa>;
type ConstanciaParaEnvio = Pick<DocumentoVerificacionEmpresa, "archivoSubidoAt" | "resultado">;
type TransaccionPerfil = {
    empresa: { updateMany: ActualizarEmpresa };
    documentoVerificacionEmpresa: { updateMany: ActualizarDocumentos; upsert: GuardarDocumento };
    bitacoraAdmin: { create: (args: Prisma.BitacoraAdminCreateArgs) => Promise<unknown> };
};

const mocks = vi.hoisted(() => ({
    getSession: vi.fn<typeof getSession>(),
    findUsuario: vi.fn<(args: Prisma.UserFindUniqueArgs) => Promise<UsuarioAutenticado | null>>(),
    findEmpresa: vi.fn<(args: Prisma.EmpresaFindFirstArgs) => Promise<Empresa | null>>(),
    actualizarEmpresa: vi.fn<ActualizarEmpresa>(),
    actualizarEmpresaEnTx: vi.fn<ActualizarEmpresa>(),
    invalidarDocumentos: vi.fn<ActualizarDocumentos>(),
    guardarDocumento: vi.fn<GuardarDocumento>(),
    findDocumento: vi.fn<(args: Prisma.DocumentoVerificacionEmpresaFindUniqueArgs) => Promise<ConstanciaParaEnvio | null>>(),
    transaccion: vi.fn<(callback: (tx: TransaccionPerfil) => Promise<boolean>) => Promise<boolean>>(),
    bitacora: vi.fn<(args: Prisma.BitacoraAdminCreateArgs) => Promise<unknown>>(),
    validarImagen: vi.fn<typeof validarImagenSegura>(),
    validarPdf: vi.fn<typeof validarPdfSeguro>(),
    guardarArchivo: vi.fn<typeof guardarArchivo>(),
    eliminarArchivo: vi.fn<typeof eliminarArchivo>(),
    revalidatePath: vi.fn<typeof revalidatePath>(),
    avisarAdmins: vi.fn<(tx: unknown, solicitud: { empresaId: number; nombreComercial: string | null; reenvio: boolean; enviadaAt: Date }) => Promise<number>>(),
}));

vi.mock("@/lib/notificaciones/solicitudEmpresa", () => ({ avisarSolicitudAAdmins: mocks.avisarAdmins }));

vi.mock("@/lib/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/lib/prisma", () => ({
    prisma: {
        user: { findUnique: mocks.findUsuario },
        empresa: { findFirst: mocks.findEmpresa, updateMany: mocks.actualizarEmpresa },
        documentoVerificacionEmpresa: { findUnique: mocks.findDocumento },
        $transaction: mocks.transaccion,
    },
}));
vi.mock("@/lib/fileSecurity", () => ({
    validarImagenSegura: mocks.validarImagen,
    validarPdfSeguro: mocks.validarPdf,
}));
vi.mock("@/lib/uploadService", () => ({
    guardarArchivo: mocks.guardarArchivo,
    eliminarArchivo: mocks.eliminarArchivo,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

import * as auth from "@/lib/auth/requireUser";
import { huellaImagen } from "@/lib/empresas/cambiosPerfilPublico";
import {
    actualizarBannerEmpresa,
    actualizarLogoEmpresa,
    agregarFotoEmpresa,
    eliminarBannerEmpresa,
    eliminarFotoEmpresa,
    eliminarLogoEmpresa,
    enviarSolicitudVerificacion,
    guardarConstanciaFiscal,
    guardarPaso1Empresa,
    guardarPaso2Empresa,
    guardarPaso3Empresa,
    guardarTelefonoEmpresa,
} from "./perfilEmpresa";

const FECHA = new Date("2026-06-15T12:00:00Z");
const FOTO_PROPIA = "https://archivos.example.test/empresa-19/propia.png";
const OTRA_FOTO = "https://archivos.example.test/empresa-19/otra.png";
const ARCHIVO_NUEVO = "data:image/png;base64,bnVldmE=";
const DATOS_LEGALES = {
    rfc: "AAA010101AAA",
    razon_social: "Empresa de Prueba SA",
    estado: "Quintana Roo",
    municipio: "Othon P. Blanco",
};
const DATOS_CONTACTO = {
    nombre: "ana",
    apellidoPaterno: "perez",
    apellidoMaterno: "lopez",
    cargo_contacto: "recursos humanos",
    telefono_contacto: "9831234567",
    contactoAutorizado: true,
};

function empresaFixture(estatus: EstatusEmpresa = "SIN_ENVIAR"): Empresa {
    return {
        id: 19,
        usuarioId: 7,
        nombre_comercial: "Empresa de Prueba",
        ...DATOS_LEGALES,
        descripcion: "Empresa dedicada a servicios profesionales.",
        logo_url: "https://archivos.example.test/empresa-19/logo.png",
        banner_url: "https://archivos.example.test/empresa-19/banner.png",
        sitio_web: null,
        enlaces: null,
        ...DATOS_CONTACTO,
        contactoAutorizadoAt: FECHA,
        fotos_empresa: [FOTO_PROPIA],
        estatus_verificacion: estatus,
        motivo_rechazo: null, primeraAprobacionAt: null, estatusAntesDeSuspension: null, suspendidaAt: null, solicitudEnviadaAt: null, resumenPostulacionesHasta: null,
        createdAt: FECHA,
        updatedAt: FECHA,
    };
}

function usuarioFixture(empresa: Empresa | null = empresaFixture()): UsuarioAutenticado {
    return {
        id: 7,
        correo: "empresa@example.test",
        rol: "EMPRESA",
        estadoCuenta: "ACTIVA" as const,
        verifiedAt: FECHA,
        deletedAt: null,
        estudiante: null,
        empresa,
        admin: null,
    };
}

function documentoFixture(): DocumentoVerificacionEmpresa {
    return {
        id: 23,
        empresaId: 19,
        archivoBase64: "JVBERi0=",
        archivoSubidoAt: FECHA,
        resultado: "PENDIENTE",
        revisadaAt: null,
        revisadaPorId: null,
        validadaBase64: null,
        validadaSubidaAt: null,
        validadaRevisadaAt: null,
        validadaSha256: null,
    };
}

function formularioArchivo(campo: string): FormData {
    const formulario = new FormData();
    const esPdf = campo === "constanciaFiscal";
    formulario.set(campo, new File([esPdf ? "%PDF-" : "imagen"], esPdf ? "fiscal.pdf" : "foto.png", {
        type: esPdf ? "application/pdf" : "image/png",
    }));
    return formulario;
}

function expectSinEfectos() {
    expect(mocks.findEmpresa).not.toHaveBeenCalled();
    expect(mocks.findDocumento).not.toHaveBeenCalled();
    expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
    expect(mocks.actualizarEmpresaEnTx).not.toHaveBeenCalled();
    expect(mocks.invalidarDocumentos).not.toHaveBeenCalled();
    expect(mocks.guardarDocumento).not.toHaveBeenCalled();
    expect(mocks.transaccion).not.toHaveBeenCalled();
    expect(mocks.validarImagen).not.toHaveBeenCalled();
    expect(mocks.validarPdf).not.toHaveBeenCalled();
    expect(mocks.guardarArchivo).not.toHaveBeenCalled();
    expect(mocks.eliminarArchivo).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
}

function expectVistasPerfilActualizadas() {
    expect(mocks.revalidatePath.mock.calls).toHaveLength(6);
    expect(mocks.revalidatePath.mock.calls).toEqual(expect.arrayContaining([
        ["/empresa", "layout"],
        ["/empresa/inicio"],
        ["/empresa/perfil-empresa"],
        ["/empresa/perfil-empresa/editar", "layout"],
        [`/perfil-publico-empresa/${encodeId(19)}`],
        ["/admin", "layout"],
    ]));
    expect(mocks.revalidatePath).not.toHaveBeenCalledWith("/perfil-publico-empresa/19");
}

const CARGAS = [
    { nombre: "guardarConstanciaFiscal", campo: "constanciaFiscal", ejecutar: guardarConstanciaFiscal, maxBytes: 4 * 1024 * 1024 },
    { nombre: "actualizarLogoEmpresa", campo: "logo", ejecutar: actualizarLogoEmpresa, maxBytes: 2 * 1024 * 1024 },
    { nombre: "actualizarBannerEmpresa", campo: "banner", ejecutar: actualizarBannerEmpresa, maxBytes: 3 * 1024 * 1024 },
    { nombre: "agregarFotoEmpresa", campo: "foto", ejecutar: agregarFotoEmpresa, maxBytes: 3 * 1024 * 1024 },
];
/** Datos de verificación: solo antes de aprobarse o en correcciones (DEC-017). */
const ACCIONES_VERIFICACION = [
    { nombre: "guardarPaso1Empresa", ejecutar: () => guardarPaso1Empresa(DATOS_LEGALES) },
    { nombre: "guardarPaso2Empresa", ejecutar: () => guardarPaso2Empresa(DATOS_CONTACTO) },
    ...CARGAS.filter(({ campo }) => campo === "constanciaFiscal")
        .map(({ nombre, campo, ejecutar }) => ({ nombre, ejecutar: () => ejecutar(formularioArchivo(campo)) })),
];
/** Perfil público: también la aprobada (RN-EMP-11). */
const ACCIONES_PERFIL_PUBLICO = [
    { nombre: "guardarPaso3Empresa", ejecutar: () => guardarPaso3Empresa({ descripcion: "Servicios profesionales" }) },
    { nombre: "guardarTelefonoEmpresa", ejecutar: () => guardarTelefonoEmpresa({ telefono_contacto: "9837654321" }) },
    ...CARGAS.filter(({ campo }) => campo !== "constanciaFiscal")
        .map(({ nombre, campo, ejecutar }) => ({ nombre, ejecutar: () => ejecutar(formularioArchivo(campo)) })),
    { nombre: "eliminarBannerEmpresa", ejecutar: eliminarBannerEmpresa },
    { nombre: "eliminarFotoEmpresa", ejecutar: () => eliminarFotoEmpresa(FOTO_PROPIA) },
];
const ACCIONES_EDICION = [
    ...ACCIONES_VERIFICACION,
    ...ACCIONES_PERFIL_PUBLICO,
    { nombre: "eliminarLogoEmpresa", ejecutar: eliminarLogoEmpresa },
];
const TODAS_LAS_ACCIONES = [
    ...ACCIONES_EDICION,
    { nombre: "enviarSolicitudVerificacion", ejecutar: enviarSolicitudVerificacion },
];
// RN-EMP-13 (DEC-016): en revisión la empresa no edita nada, ni llamando a la acción directo
const ESTADOS_D05 = [
    { estado: "SIN_ENVIAR", editable: true },
    { estado: "REQUIERE_CAMBIOS", editable: true },
    { estado: "PENDIENTE", editable: false },
    { estado: "APROBADA", editable: false },
    { estado: "RECHAZADA", editable: false },
    { estado: "SUSPENDIDA", editable: false },
] as const;
const ESTADOS_PERFIL_PUBLICO = [
    { estado: "SIN_ENVIAR", editable: true },
    { estado: "REQUIERE_CAMBIOS", editable: true },
    { estado: "PENDIENTE", editable: false },
    { estado: "APROBADA", editable: true },
    { estado: "RECHAZADA", editable: false },
    { estado: "SUSPENDIDA", editable: false },
] as const;
const CASOS_NO_AUTORIZADOS = [
    { nombre: "sin sesion", preparar: () => mocks.getSession.mockResolvedValue(null) },
    { nombre: "usuario inexistente", preparar: () => mocks.findUsuario.mockResolvedValue(null) },
    { nombre: "rol ADMIN con perfil empresarial", preparar: () => mocks.findUsuario.mockResolvedValue({ ...usuarioFixture(), rol: "ADMIN" }) },
    { nombre: "rol ESTUDIANTE con perfil empresarial", preparar: () => mocks.findUsuario.mockResolvedValue({ ...usuarioFixture(), rol: "ESTUDIANTE" }) },
    { nombre: "cuenta inactiva", preparar: () => mocks.findUsuario.mockResolvedValue({ ...usuarioFixture(), estadoCuenta: "DESACTIVADA" as const }) },
    { nombre: "cuenta eliminada", preparar: () => mocks.findUsuario.mockResolvedValue({ ...usuarioFixture(), deletedAt: FECHA, estadoCuenta: "BAJA_SOLICITADA" as const }) },
    { nombre: "correo sin verificar", preparar: () => mocks.findUsuario.mockResolvedValue({ ...usuarioFixture(), verifiedAt: null, estadoCuenta: "PENDIENTE" as const }) },
];

beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(auth, "getUsuarioAutenticado");
    mocks.getSession.mockResolvedValue({ userId: 7 });
    mocks.findUsuario.mockResolvedValue(usuarioFixture());
    mocks.findEmpresa.mockResolvedValue(null);
    mocks.actualizarEmpresa.mockResolvedValue({ count: 1 });
    mocks.actualizarEmpresaEnTx.mockResolvedValue({ count: 1 });
    mocks.invalidarDocumentos.mockResolvedValue({ count: 1 });
    mocks.guardarDocumento.mockResolvedValue(documentoFixture());
    mocks.findDocumento.mockResolvedValue({ archivoSubidoAt: FECHA, resultado: "PENDIENTE" });
    mocks.transaccion.mockImplementation(async (callback) => callback({
        empresa: { updateMany: mocks.actualizarEmpresaEnTx },
        documentoVerificacionEmpresa: { updateMany: mocks.invalidarDocumentos, upsert: mocks.guardarDocumento },
        bitacoraAdmin: { create: mocks.bitacora },
    }));
    mocks.validarImagen.mockResolvedValue({ valido: true, buffer: Buffer.from("imagen"), mimeType: "image/png" });
    mocks.validarPdf.mockResolvedValue({ valido: true, buffer: Buffer.from("%PDF-") });
    mocks.guardarArchivo.mockResolvedValue(ARCHIVO_NUEVO);
    mocks.eliminarArchivo.mockResolvedValue(undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe.each(TODAS_LAS_ACCIONES)("autorizacion de $nombre", ({ ejecutar }) => {
    it.each(CASOS_NO_AUTORIZADOS)("rechaza $nombre antes de procesar archivos", async ({ preparar }) => {
        preparar();
        const leerFormulario = vi.spyOn(FormData.prototype, "get");
        const leerArchivo = vi.spyOn(File.prototype, "arrayBuffer");

        expect(await ejecutar()).toEqual({ error: "No autorizado" });

        expect(auth.getUsuarioAutenticado).toHaveBeenCalledExactlyOnceWith({
            rolesPermitidos: ["EMPRESA"], incluirDetalles: false,
        });
        expect(leerFormulario).not.toHaveBeenCalled();
        expect(leerArchivo).not.toHaveBeenCalled();
        expectSinEfectos();
    });

    it("rechaza una cuenta EMPRESA sin empresa asociada", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(null));
        const leerFormulario = vi.spyOn(FormData.prototype, "get");

        expect(await ejecutar()).toHaveProperty("error");
        expect(leerFormulario).not.toHaveBeenCalled();
        expectSinEfectos();
    });
});

async function comprobarEdicionSegunEstado(ejecutar: () => Promise<unknown>, estado: EstatusEmpresa, editable: boolean) {
    const leerFormulario = vi.spyOn(FormData.prototype, "get");
    const leerArchivo = vi.spyOn(File.prototype, "arrayBuffer");

    const resultado = await ejecutar();

    if (!editable) {
        expect(resultado).toEqual({ error: "No puedes editar el perfil en el estado actual de la empresa." });
        expect(leerFormulario).not.toHaveBeenCalled();
        expect(leerArchivo).not.toHaveBeenCalled();
        expectSinEfectos();
        return;
    }

    expect(resultado).toMatchObject({ success: true });
    expect(auth.getUsuarioAutenticado).toHaveBeenCalledExactlyOnceWith({
        rolesPermitidos: ["EMPRESA"], incluirDetalles: false,
    });
    expect(mocks.findUsuario).toHaveBeenCalledExactlyOnceWith({
        where: { id: 7 },
        select: {
            id: true, correo: true, rol: true, estadoCuenta: true, verifiedAt: true, deletedAt: true,
            estudiante: true, empresa: true, admin: true,
        },
    });
    const escrituras = [...mocks.actualizarEmpresa.mock.calls, ...mocks.actualizarEmpresaEnTx.mock.calls];
    expect(escrituras).toHaveLength(1);
    expect(escrituras[0][0].where).toMatchObject({
        id: 19, usuarioId: 7, estatus_verificacion: estado, updatedAt: FECHA,
    });
    expectVistasPerfilActualizadas();
}

describe.each(ACCIONES_VERIFICACION)("D05 y RN-EMP-13 en $nombre (datos de verificación)", ({ ejecutar }) => {
    it.each(ESTADOS_D05)("estado $estado: editable=$editable", async ({ estado, editable }) => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture(estado)));
        await comprobarEdicionSegunEstado(ejecutar, estado, editable);
    });
});

describe.each(ACCIONES_PERFIL_PUBLICO)("RN-EMP-11 y RN-EMP-13 en $nombre (perfil público)", ({ ejecutar }) => {
    it.each(ESTADOS_PERFIL_PUBLICO)("estado $estado: editable=$editable", async ({ estado, editable }) => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture({ ...empresaFixture(estado), fotos_empresa: [FOTO_PROPIA, OTRA_FOTO] }));
        await comprobarEdicionSegunEstado(ejecutar, estado, editable);
    });
});

describe("RN-EMP-11 la aprobada reemplaza, pero no quita (DEC-017, DEC-070)", () => {
    beforeEach(() => mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture("APROBADA"))));

    it("RN-EMP-11 no guarda la descripción vacía", async () => {
        expect(await guardarPaso3Empresa({ descripcion: "   ", sitio_web: "https://example.test" }))
            .toEqual({ error: "Tu empresa está verificada: la descripción no puede quedar vacía." });
        expectSinEfectos();
    });

    it("RN-EMP-11 no quita el logo, aunque llamen a la acción directo", async () => {
        expect(await eliminarLogoEmpresa()).toEqual({ error: "Tu empresa está verificada: puedes cambiar el logo, pero no quitarlo." });
        expectSinEfectos();
    });

    it("RN-EMP-11 no borra su única foto; con una nueva subida, sí la anterior (DEC-070)", async () => {
        expect(await eliminarFotoEmpresa(FOTO_PROPIA))
            .toEqual({ error: "Tu empresa está verificada: debe quedar al menos una foto. Sube la nueva antes de quitar la última." });
        expectSinEfectos();

        mocks.findUsuario.mockResolvedValue(usuarioFixture({ ...empresaFixture("APROBADA"), fotos_empresa: [FOTO_PROPIA, OTRA_FOTO] }));
        expect(await eliminarFotoEmpresa(FOTO_PROPIA)).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
            where: expect.objectContaining({ estatus_verificacion: "APROBADA", fotos_empresa: { equals: [FOTO_PROPIA, OTRA_FOTO] } }),
            data: { fotos_empresa: [OTRA_FOTO] },
        }));
    });

    it("RN-EMP-11 reemplaza el logo y sigue aprobada: no cambia su estado", async () => {
        expect(await actualizarLogoEmpresa(formularioArchivo("logo"))).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ data: { logo_url: ARCHIVO_NUEVO } }));
    });

    it("RN-EMP-11 el teléfono se cambia sin tocar el contacto autorizado", async () => {
        expect(await guardarTelefonoEmpresa({ telefono_contacto: " 9837654321 ", nombre: "Otra", contactoAutorizado: false })).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ data: { telefono_contacto: "9837654321" } }));
        mocks.actualizarEmpresa.mockClear();
        expect(await guardarTelefonoEmpresa({ telefono_contacto: "" })).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledWith(expect.objectContaining({ data: { telefono_contacto: null } }));
    });

    it("RN-EMP-11 rechaza un teléfono que no tiene 10 dígitos", async () => {
        expect(await guardarTelefonoEmpresa({ telefono_contacto: "12345" })).toEqual({ error: "El teléfono debe tener 10 dígitos." });
        expectSinEfectos();
    });

    it("RN-EMP-11 los datos de verificación siguen bloqueados para la aprobada", async () => {
        for (const ejecutar of [() => guardarPaso1Empresa(DATOS_LEGALES), () => guardarPaso2Empresa(DATOS_CONTACTO)]) {
            expect(await ejecutar()).toEqual({ error: "No puedes editar el perfil en el estado actual de la empresa." });
        }
        expectSinEfectos();
    });
});

describe("DEC-092 registro de cambios del perfil público", () => {
    const yaAprobada = (cambios: Partial<Empresa> = {}) =>
        ({ ...empresaFixture("APROBADA"), primeraAprobacionAt: new Date("2026-10-01T12:00:00Z"), ...cambios });

    it("DEC-092 la que ya fue aprobada deja en la bitácora qué cambió de sus textos, en la misma operación", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(yaAprobada()));
        expect(await guardarPaso3Empresa({ descripcion: "Hotel boutique en Bacalar", sitio_web: "https://hotel.test" })).toEqual({ success: true });

        expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledWith(expect.objectContaining({
            data: { descripcion: "Hotel boutique en Bacalar", sitio_web: "https://hotel.test", enlaces: { linkedin: "", facebook: "" } },
        }));
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({ data: expect.objectContaining({
            actorTipo: "EMPRESA", accion: "EMPRESA_PERFIL_PUBLICO_EDITADO", objetivoTipo: "EMPRESA", objetivoId: 19,
            antes: { descripcion: "Empresa dedicada a servicios profesionales.", sitioWeb: null },
            despues: { descripcion: "Hotel boutique en Bacalar", sitioWeb: "https://hotel.test" },
        }) });
    });

    it("DEC-092 de las imágenes guarda la huella, no la imagen", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(yaAprobada()));
        expect(await actualizarLogoEmpresa(formularioArchivo("logo"))).toEqual({ success: true });
        const { despues } = mocks.bitacora.mock.calls[0][0].data as { despues: Record<string, string> };
        expect(despues.logo).toBe(huellaImagen(ARCHIVO_NUEVO));
        expect(JSON.stringify(mocks.bitacora.mock.calls[0][0])).not.toContain("bnVldmE=");

        mocks.bitacora.mockClear();
        expect(await agregarFotoEmpresa(formularioArchivo("foto"))).toMatchObject({ success: true });
        expect(mocks.bitacora.mock.calls[0][0].data).toMatchObject({
            antes: { fotos: 1 }, despues: { fotos: 2, fotoAgregada: huellaImagen(ARCHIVO_NUEVO) },
        });
    });

    it("DEC-092 si no cambió nada, o nunca fue aprobada, no escribe en la bitácora", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(yaAprobada({ telefono_contacto: "9831234567" })));
        expect(await guardarTelefonoEmpresa({ telefono_contacto: "9831234567" })).toEqual({ success: true });
        mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture("SIN_ENVIAR")));
        expect(await guardarTelefonoEmpresa({ telefono_contacto: "9830000000" })).toEqual({ success: true });

        expect(mocks.bitacora).not.toHaveBeenCalled();
        expect(mocks.transaccion).not.toHaveBeenCalled();
    });

    it("DEC-092 si la empresa cambió mientras tanto, no queda registro de un cambio que no se guardó", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(yaAprobada()));
        mocks.actualizarEmpresaEnTx.mockResolvedValue({ count: 0 });
        expect(await guardarTelefonoEmpresa({ telefono_contacto: "9837654321" })).toHaveProperty("error");
        expect(mocks.bitacora).not.toHaveBeenCalled();
    });
});

describe("eliminarLogoEmpresa antes de aprobarse", () => {
    it.each(["SIN_ENVIAR", "REQUIERE_CAMBIOS"] as const)("estado %s: puede quitar el logo", async (estado) => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture(estado)));
        await comprobarEdicionSegunEstado(eliminarLogoEmpresa, estado, true);
    });

    it.each(["PENDIENTE", "RECHAZADA", "SUSPENDIDA"] as const)("estado %s: no edita", async (estado) => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture(estado)));
        await comprobarEdicionSegunEstado(eliminarLogoEmpresa, estado, false);
    });
});

describe.each(TODAS_LAS_ACCIONES)("conflictos de $nombre", ({ ejecutar }) => {
    it("rechaza la escritura si cambio el estado, propietario o perfil observado", async () => {
        mocks.actualizarEmpresa.mockResolvedValue({ count: 0 });
        mocks.actualizarEmpresaEnTx.mockResolvedValue({ count: 0 });

        expect(await ejecutar()).toEqual({
            error: "El perfil o el estado de tu empresa cambió. Recarga la página e intenta de nuevo.",
        });

        const escrituras = [...mocks.actualizarEmpresa.mock.calls, ...mocks.actualizarEmpresaEnTx.mock.calls];
        expect(escrituras).toHaveLength(1);
        expect(escrituras[0][0].where).toMatchObject({
            id: 19, usuarioId: 7, estatus_verificacion: "SIN_ENVIAR", updatedAt: FECHA,
        });
        expect(mocks.invalidarDocumentos).not.toHaveBeenCalled();
        expect(mocks.guardarDocumento).not.toHaveBeenCalled();
        expect(mocks.eliminarArchivo).not.toHaveBeenCalled();
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });
});

describe("validacion de datos legales y contacto", () => {
    it.each([null, undefined, "texto", [], 7])("rechaza entradas legales unknown: %s", async (data) => {
        expect(await guardarPaso1Empresa(data)).toHaveProperty("error");
        expectSinEfectos();
    });

    it.each([
        { ...DATOS_LEGALES, rfc: "invalido" },
        { ...DATOS_LEGALES, razon_social: "  " },
        { ...DATOS_LEGALES, razon_social: "a".repeat(201) },
        { ...DATOS_LEGALES, estado: " " },
        { ...DATOS_LEGALES, municipio: 8 },
    ])("rechaza datos legales invalidos: %o", async (data) => {
        expect(await guardarPaso1Empresa(data)).toHaveProperty("error");
        expectSinEfectos();
    });

    it("normaliza RFC y espacios sin invalidar documentos si no cambian los datos fiscales", async () => {
        expect(await guardarPaso1Empresa({
            rfc: " aaa010101aaa ", razon_social: " Empresa de Prueba SA ",
            estado: " Quintana Roo ", municipio: " Othon P. Blanco ",
        })).toEqual({ success: true });

        expect(mocks.findEmpresa).toHaveBeenCalledExactlyOnceWith({
            where: { rfc: DATOS_LEGALES.rfc, NOT: { usuarioId: 7 } },
        });
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledWith(expect.objectContaining({ data: DATOS_LEGALES }));
        expect(mocks.invalidarDocumentos).not.toHaveBeenCalled();
    });

    it("conserva el error de RFC ocupado sin escribir", async () => {
        mocks.findEmpresa.mockResolvedValue({ ...empresaFixture(), id: 20, usuarioId: 8 });
        expect(await guardarPaso1Empresa(DATOS_LEGALES)).toEqual({ error: "Este RFC ya está registrado por otra empresa." });
        expect(mocks.transaccion).not.toHaveBeenCalled();
    });

    it.each([
        null, undefined, "texto", [],
        { ...DATOS_CONTACTO, nombre: " " },
        { ...DATOS_CONTACTO, apellidoPaterno: "a" },
        { ...DATOS_CONTACTO, cargo_contacto: "a".repeat(151) },
        { ...DATOS_CONTACTO, telefono_contacto: "983" },
        { ...DATOS_CONTACTO, contactoAutorizado: false },
        { ...DATOS_CONTACTO, contactoAutorizado: "true" },
    ])("rechaza datos de contacto unknown o invalidos: %o", async (data) => {
        expect(await guardarPaso2Empresa(data)).toHaveProperty("error");
        expectSinEfectos();
    });

    it("conserva capitalizacion y normaliza campos opcionales vacios", async () => {
        expect(await guardarPaso2Empresa({
            ...DATOS_CONTACTO, nombre: " ana ", apellidoMaterno: "  ", telefono_contacto: "  ",
        })).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledWith(expect.objectContaining({
            data: {
                nombre: "Ana", apellidoPaterno: "Perez", apellidoMaterno: null,
                cargo_contacto: "Recursos Humanos", telefono_contacto: null,
                contactoAutorizado: true, contactoAutorizadoAt: expect.any(Date),
            },
        }));
    });
});

describe("invalidacion fiscal atomica", () => {
    it.each([
        { rfc: "BBB010101BBB" },
        { razon_social: "Nueva Razon Social SA" },
    ])("invalida la constancia dentro de la transaccion al cambiar %o", async (cambio) => {
        expect(await guardarPaso1Empresa({ ...DATOS_LEGALES, ...cambio })).toEqual({ success: true });
        expect(mocks.transaccion).toHaveBeenCalledOnce();
        expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({ rfc: DATOS_LEGALES.rfc, razon_social: DATOS_LEGALES.razon_social }),
        }));
        expect(mocks.invalidarDocumentos).toHaveBeenCalledExactlyOnceWith({
            where: { empresaId: 19 },
            data: {
                archivoBase64: null, archivoSubidoAt: null, resultado: "PENDIENTE",
                revisadaAt: null, revisadaPorId: null,
            },
        });
    });

    it("no invalida la constancia por un cambio de ubicacion", async () => {
        expect(await guardarPaso1Empresa({ ...DATOS_LEGALES, municipio: "Bacalar" })).toEqual({ success: true });
        expect(mocks.invalidarDocumentos).not.toHaveBeenCalled();
    });

    it("no invalida si la escritura fiscal condicionada no encuentra la empresa", async () => {
        mocks.actualizarEmpresaEnTx.mockResolvedValue({ count: 0 });
        expect(await guardarPaso1Empresa({ ...DATOS_LEGALES, rfc: "BBB010101BBB" })).toHaveProperty("error");
        expect(mocks.invalidarDocumentos).not.toHaveBeenCalled();
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });

    it("no anuncia exito cuando falla la invalidacion dentro de la transaccion", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.invalidarDocumentos.mockRejectedValue(new Error("fallo simulado"));
        expect(await guardarPaso1Empresa({ ...DATOS_LEGALES, rfc: "BBB010101BBB" }))
            .toEqual({ error: "Error al guardar los datos legales" });
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });
});

describe("marketing", () => {
    it.each([null, undefined, [], "texto", { descripcion: 7 }, { linkedin: false }])(
        "rechaza datos unknown invalidos: %o", async (data) => {
            expect(await guardarPaso3Empresa(data)).toHaveProperty("error");
            expectSinEfectos();
        },
    );

    describe.each(["sitio_web", "linkedin", "facebook"])("URL de %s", (campo) => {
        it.each([
            "javascript:alert(1)", "data:text/html,<script>alert(1)</script>",
            "ftp://example.test", "file:///etc/passwd", "mailto:empresa@example.test",
            "//example.test", "no-es-una-url", "https://",
        ])("rechaza %s", async (url) => {
            expect(await guardarPaso3Empresa({ [campo]: url })).toHaveProperty("error");
            expectSinEfectos();
        });
    });

    it("rechaza una descripcion de mas de 1000 caracteres", async () => {
        expect(await guardarPaso3Empresa({ descripcion: "a".repeat(1001) }))
            .toEqual({ error: "Máximo 1000 caracteres" });
        expectSinEfectos();
    });

    it("acepta 1000 caracteres tras trim y enlaces HTTP/HTTPS", async () => {
        expect(await guardarPaso3Empresa({
            descripcion: `  ${"a".repeat(1000)}  `, sitio_web: " https://example.test ",
            linkedin: " http://example.test/linkedin ", facebook: " https://example.test/facebook ",
        })).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledWith(expect.objectContaining({
            data: {
                descripcion: "a".repeat(1000), sitio_web: "https://example.test",
                enlaces: { linkedin: "http://example.test/linkedin", facebook: "https://example.test/facebook" },
            },
        }));
        expect(mocks.revalidatePath).toHaveBeenCalledWith("/empresa/perfil-empresa");
        expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin", "layout");
    });

    it.each([{}, { descripcion: "  ", sitio_web: "  ", linkedin: "  ", facebook: "" }])(
        "normaliza campos omitidos o vacios: %o", async (data) => {
            expect(await guardarPaso3Empresa(data)).toEqual({ success: true });
            expect(mocks.actualizarEmpresa).toHaveBeenCalledWith(expect.objectContaining({
                data: { descripcion: null, sitio_web: null, enlaces: { linkedin: "", facebook: "" } },
            }));
        },
    );
});

describe.each(CARGAS)("validacion de archivo en $nombre", ({ campo, ejecutar, maxBytes }) => {
    it.each([null, "", "no soy un archivo"])("rechaza un valor que no es File: %s", async (valor) => {
        const formulario = new FormData();
        if (valor !== null) formulario.set(campo, valor);

        expect(await ejecutar(formulario)).toHaveProperty("error");
        expectSinEfectos();
    });

    it("valida con el limite vigente despues de autenticar y antes de escribir", async () => {
        const formulario = formularioArchivo(campo);
        const archivo = formulario.get(campo);
        expect(await ejecutar(formulario)).toMatchObject({ success: true });
        const validador = campo === "constanciaFiscal" ? mocks.validarPdf : mocks.validarImagen;
        expect(validador).toHaveBeenCalledExactlyOnceWith(archivo, maxBytes);
        expect(auth.getUsuarioAutenticado).toHaveBeenCalledBefore(validador);
        if (campo === "constanciaFiscal") {
            expect(validador).toHaveBeenCalledBefore(mocks.transaccion);
        } else {
            expect(validador).toHaveBeenCalledBefore(mocks.guardarArchivo);
            expect(mocks.guardarArchivo).toHaveBeenCalledBefore(mocks.actualizarEmpresa);
            expect(mocks.transaccion).not.toHaveBeenCalled();
        }
    });
});

describe("constancia fiscal", () => {
    it("hace el upsert solo despues del guard de propietario y estado dentro de la misma transaccion", async () => {
        expect(await guardarConstanciaFiscal(formularioArchivo("constanciaFiscal"))).toEqual({ success: true });
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledExactlyOnceWith({
            where: {
                id: 19, usuarioId: 7, estatus_verificacion: "SIN_ENVIAR", updatedAt: FECHA,
                rfc: DATOS_LEGALES.rfc, razon_social: DATOS_LEGALES.razon_social,
            },
            data: { updatedAt: expect.any(Date) },
        });
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledBefore(mocks.guardarDocumento);
        expect(mocks.guardarDocumento).toHaveBeenCalledExactlyOnceWith({
            where: { empresaId: 19 },
            create: { empresaId: 19, archivoBase64: Buffer.from("%PDF-").toString("base64"), archivoSubidoAt: expect.any(Date) },
            update: {
                archivoBase64: Buffer.from("%PDF-").toString("base64"), archivoSubidoAt: expect.any(Date),
                resultado: "PENDIENTE", revisadaAt: null, revisadaPorId: null,
            },
        });
        expect(mocks.guardarArchivo).not.toHaveBeenCalled();
        expect(mocks.eliminarArchivo).not.toHaveBeenCalled();
        expect(mocks.revalidatePath).toHaveBeenCalledWith("/empresa/perfil-empresa/editar", "layout");
        expect(mocks.revalidatePath).toHaveBeenCalledWith("/empresa/inicio");
    });

    it.each([{ valido: false, error: "PDF rechazado" }, { valido: true }])(
        "rechaza un PDF sin validacion o buffer: %o", async (validacion) => {
            mocks.validarPdf.mockResolvedValue(validacion);
            expect(await guardarConstanciaFiscal(formularioArchivo("constanciaFiscal"))).toHaveProperty("error");
            expect(mocks.transaccion).not.toHaveBeenCalled();
            expect(mocks.guardarDocumento).not.toHaveBeenCalled();
        },
    );

    it("devuelve el error vigente si falla el upsert transaccional", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.guardarDocumento.mockRejectedValue(new Error("fallo simulado"));
        expect(await guardarConstanciaFiscal(formularioArchivo("constanciaFiscal")))
            .toEqual({ error: "No se pudo guardar la constancia. Intenta de nuevo." });
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });
});

describe("medios de la empresa", () => {
    it.each(CARGAS.filter(({ campo }) => campo !== "constanciaFiscal"))(
        "no guarda una imagen rechazada en $nombre", async ({ campo, ejecutar }) => {
            mocks.validarImagen.mockResolvedValue({ valido: false, error: "Imagen rechazada" });
            expect(await ejecutar(formularioArchivo(campo))).toEqual({ error: "Imagen rechazada" });
            expect(mocks.guardarArchivo).not.toHaveBeenCalled();
            expect(mocks.eliminarArchivo).not.toHaveBeenCalled();
            expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
        },
    );

    it.each([
        { campo: "logo", ejecutar: actualizarLogoEmpresa, urlAnterior: empresaFixture().logo_url },
        { campo: "banner", ejecutar: actualizarBannerEmpresa, urlAnterior: empresaFixture().banner_url },
    ])("reemplaza $campo antes de borrar el archivo anterior", async ({ campo, ejecutar, urlAnterior }) => {
        expect(await ejecutar(formularioArchivo(campo))).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledBefore(mocks.eliminarArchivo);
        expect(mocks.eliminarArchivo).toHaveBeenCalledExactlyOnceWith(urlAnterior);
    });

    it("rechaza una foto ajena sin llamar al almacenamiento", async () => {
        expect(await eliminarFotoEmpresa("https://archivos.example.test/empresa-20/ajena.png"))
            .toEqual({ error: "La foto no pertenece a tu empresa." });
        expectSinEfectos();
    });

    it("elimina solo la foto propia tras confirmar la escritura condicionada", async () => {
        const otraFoto = "https://archivos.example.test/empresa-19/otra.png";
        mocks.findUsuario.mockResolvedValue(usuarioFixture({ ...empresaFixture(), fotos_empresa: [FOTO_PROPIA, otraFoto] }));

        expect(await eliminarFotoEmpresa(FOTO_PROPIA)).toEqual({ success: true });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledExactlyOnceWith({
            where: {
                id: 19, usuarioId: 7, estatus_verificacion: "SIN_ENVIAR", updatedAt: FECHA,
                fotos_empresa: { equals: [FOTO_PROPIA, otraFoto] },
            },
            data: { fotos_empresa: [otraFoto] },
        });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledBefore(mocks.eliminarArchivo);
        expect(mocks.eliminarArchivo).toHaveBeenCalledExactlyOnceWith(FOTO_PROPIA);
    });

    it("conserva el limite de cinco fotos antes de procesar el archivo", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture({
            ...empresaFixture(), fotos_empresa: Array.from({ length: 5 }, () => FOTO_PROPIA),
        }));
        const formulario = formularioArchivo("foto");
        const leerFormulario = vi.spyOn(formulario, "get");
        expect(await agregarFotoEmpresa(formulario)).toEqual({ error: "Máximo 5 fotos permitidas. Elimina una para subir otra." });
        expect(leerFormulario).not.toHaveBeenCalled();
        expectSinEfectos();
    });

    it("HZ-115 la primera foto de una empresa sin fotos se condiciona a la lista vacía o NULL", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture({ ...empresaFixture(), fotos_empresa: [] }));
        expect(await agregarFotoEmpresa(formularioArchivo("foto"))).toEqual({ success: true, url: ARCHIVO_NUEVO });
        const where = mocks.actualizarEmpresa.mock.calls[0][0].where;
        expect(where?.OR).toEqual([{ fotos_empresa: { equals: null } }, { fotos_empresa: { isEmpty: true } }]);
        expect(where).not.toHaveProperty("fotos_empresa");
    });

    it("condiciona la carga a la lista observada y conserva la URL de respuesta", async () => {
        expect(await agregarFotoEmpresa(formularioArchivo("foto"))).toEqual({ success: true, url: ARCHIVO_NUEVO });
        expect(mocks.actualizarEmpresa).toHaveBeenCalledWith(expect.objectContaining({
            where: expect.objectContaining({ fotos_empresa: { equals: [FOTO_PROPIA] } }),
            data: { fotos_empresa: { push: ARCHIVO_NUEVO } },
        }));
    });
});

describe("enviarSolicitudVerificacion", () => {
    it.each(ESTADOS_D05)("solo permite enviar desde SIN_ENVIAR o REQUIERE_CAMBIOS: $estado", async ({ estado }) => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture(empresaFixture(estado)));
        const resultado = await enviarSolicitudVerificacion();

        if (estado !== "SIN_ENVIAR" && estado !== "REQUIERE_CAMBIOS") {
            expect(resultado).toEqual({ error: "Tu solicitud ya fue enviada o no se puede reenviar." });
            expectSinEfectos();
            return;
        }

        expect(resultado).toEqual({ success: true });
        // RN-ADM-10 (DEC-051): guarda la fecha del envío o reenvío
        expect(mocks.actualizarEmpresaEnTx).toHaveBeenCalledExactlyOnceWith({
            where: { id: 19, usuarioId: 7, estatus_verificacion: estado, updatedAt: FECHA },
            data: { estatus_verificacion: "PENDIENTE", motivo_rechazo: null, solicitudEnviadaAt: expect.any(Date) },
        });
        // RN-ADM-07 (DEC-050): el envío queda en la bitácora, hecho por la empresa
        expect(mocks.bitacora).toHaveBeenCalledExactlyOnceWith({ data: {
            actorTipo: "EMPRESA", adminId: null, actorNombre: null, accion: "SOLICITUD_ENVIADA", objetivoTipo: "EMPRESA",
            objetivoId: 19, motivo: null, antes: { estatus: estado }, despues: { estatus: "PENDIENTE" },
        } });
        // RN-NOT-05, RN-ADM-08 (DEC-055): avisa a los admins en la misma transacción, con la misma fecha del envío
        const fechaGuardada = mocks.actualizarEmpresaEnTx.mock.calls[0][0].data.solicitudEnviadaAt;
        expect(mocks.avisarAdmins).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
            empresaId: 19, nombreComercial: empresaFixture().nombre_comercial, reenvio: estado === "REQUIERE_CAMBIOS",
            enviadaAt: fechaGuardada,
        });
        expectVistasPerfilActualizadas();
    });

    it("RN-NOT-05 si la empresa cambió mientras tanto, no avisa a los admins", async () => {
        mocks.actualizarEmpresaEnTx.mockResolvedValue({ count: 0 });
        expect(await enviarSolicitudVerificacion()).toHaveProperty("error");
        expect(mocks.avisarAdmins).not.toHaveBeenCalled();
    });

    it.each<ConstanciaParaEnvio | null>([
        null,
        { archivoSubidoAt: null, resultado: "PENDIENTE" },
        { archivoSubidoAt: FECHA, resultado: "CORRECCION_REQUERIDA" },
    ])("no envia sin una constancia lista: %o", async (constancia) => {
        mocks.findDocumento.mockResolvedValue(constancia);
        expect(await enviarSolicitudVerificacion()).toEqual({
            error: "Adjunta la Constancia de Situación Fiscal para enviar tu expediente a revisión.",
        });
        expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
        expect(mocks.revalidatePath).not.toHaveBeenCalled();
    });

    it("acepta una constancia validada cuyo archivo ya se elimino", async () => {
        mocks.findDocumento.mockResolvedValue({ archivoSubidoAt: null, resultado: "VALIDADA" });
        expect(await enviarSolicitudVerificacion()).toEqual({ success: true });
    });

    it("conserva el error de perfil incompleto sin enviar", async () => {
        mocks.findUsuario.mockResolvedValue(usuarioFixture({ ...empresaFixture(), descripcion: null }));
        expect(await enviarSolicitudVerificacion()).toEqual({
            error: "Tu perfil está al 75%. Complétalo al 100% para poder enviar la solicitud.",
        });
        expect(mocks.actualizarEmpresa).not.toHaveBeenCalled();
    });
});
