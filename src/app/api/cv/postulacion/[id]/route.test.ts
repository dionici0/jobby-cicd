import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta, EstatusPostulacion, RolUsuario } from "@prisma/client";

const mocks = vi.hoisted(() => ({
    usuario: vi.fn(), findFirst: vi.fn(), archivo: vi.fn(),
}));
vi.mock("@/lib/auth/requireUser", () => ({ getUsuarioAutenticado: mocks.usuario }));
vi.mock("@/lib/prisma", () => ({
    prisma: { postulacion: { findFirst: mocks.findFirst }, archivoCV: { findUnique: mocks.archivo } },
}));
vi.mock("@/lib/utils/hash", () => ({
    decodeId: (hash: string) => (hash === "hash-10" ? 10 : null), encodeId: (id: number) => `hash-${id}`,
}));

import { GET } from "./route";

const PDF = Buffer.from("%PDF-1.4 cv");

function cuenta(rol: RolUsuario, extra: Record<string, unknown> = {}) {
    return {
        id: 7, rol, estadoCuenta: EstadoCuenta.ACTIVA,
        admin: rol === RolUsuario.ADMIN ? { id: 1, usuarioId: 7 } : null,
        empresa: rol === RolUsuario.EMPRESA ? { id: 4, usuarioId: 7, estatus_verificacion: "APROBADA", primeraAprobacionAt: null } : null,
        estudiante: rol === RolUsuario.ESTUDIANTE ? { id: 3, usuarioId: 7 } : null,
        ...extra,
    };
}

function postulacion(extra: Record<string, unknown> = {}) {
    return {
        estatus: EstatusPostulacion.EN_REVISION, editableHasta: new Date(Date.now() - 60_000), motivoResolucion: null,
        canceladaAt: null, cvArchivoId: 55, estudiante: { usuario: { estadoCuenta: EstadoCuenta.ACTIVA } }, ...extra,
    };
}

const abrir = (id = "hash-10") => GET(new Request(`http://localhost/api/cv/postulacion/${id}`), { params: Promise.resolve({ id }) });

beforeEach(() => {
    vi.resetAllMocks();
    mocks.usuario.mockResolvedValue(cuenta(RolUsuario.EMPRESA));
    mocks.findFirst.mockResolvedValue(postulacion());
    mocks.archivo.mockResolvedValue({ contenido: new Uint8Array(PDF) });
});

describe("GET /api/cv/postulacion/[id] (RN-POS-05)", () => {
    it("RN-POS-05 la empresa de la vacante recibe el PDF, sin caché compartida", async () => {
        const res = await abrir();
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toBe("application/pdf");
        expect(res.headers.get("Cache-Control")).toBe("private, no-store");
        expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
        expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("%PDF-1.4 cv");
        // La consulta ya filtra que sea de su vacante y con la gracia terminada
        expect(mocks.findFirst.mock.calls[0][0].where).toMatchObject({ id: 10, vacante: { empresaId: 4 } });
        expect(mocks.archivo).toHaveBeenCalledWith({ where: { id: 55 }, select: { contenido: true } });
    });

    it("RN-POS-05 el estudiante también lo abre", async () => {
        mocks.usuario.mockResolvedValue(cuenta(RolUsuario.ESTUDIANTE));
        expect((await abrir()).status).toBe(200);
    });

    it("DEC-045 (KAN-47) un admin no lo abre: la escuela no ve postulaciones", async () => {
        mocks.usuario.mockResolvedValue(cuenta(RolUsuario.ADMIN));
        expect((await abrir()).status).toBe(404);
        expect(mocks.findFirst).not.toHaveBeenCalled();
    });

    const casos: Array<[string, () => void, string?]> = [
        ["sin sesión", () => { mocks.usuario.mockResolvedValue(null); }],
        ["con una dirección inválida", () => undefined, "otro"],
        ["con otra empresa (la consulta no la encuentra)", () => { mocks.findFirst.mockResolvedValue(null); }],
        ["con la postulación cancelada", () => { mocks.findFirst.mockResolvedValue(postulacion({ estatus: EstatusPostulacion.CANCELADA })); }],
        ["si el estudiante ya no se muestra (RN-GEN-05)", () => {
            mocks.findFirst.mockResolvedValue(postulacion({ estudiante: { usuario: { estadoCuenta: EstadoCuenta.DESACTIVADA } } }));
        }],
        ["si la postulación no tiene CV", () => { mocks.findFirst.mockResolvedValue(postulacion({ cvArchivoId: null })); }],
        ["con la cuenta pendiente de verificar", () => {
            mocks.usuario.mockResolvedValue(cuenta(RolUsuario.EMPRESA, { estadoCuenta: EstadoCuenta.PENDIENTE }));
        }],
        // RN-EMP-07 (DEC-026): tampoco escribiendo la dirección
        ["a una empresa suspendida (RN-EMP-07)", () => {
            mocks.usuario.mockResolvedValue(cuenta(RolUsuario.EMPRESA, {
                empresa: { id: 4, usuarioId: 7, estatus_verificacion: "SUSPENDIDA", primeraAprobacionAt: new Date() },
            }));
        }],
    ];
    it.each(casos)("RN-POS-05 responde «no encontrado» %s, sin leer el archivo", async (_caso, preparar, id) => {
        preparar();
        const res = await abrir(id ?? "hash-10");
        expect(res.status).toBe(404);
        expect(mocks.archivo).not.toHaveBeenCalled();
    });
});
