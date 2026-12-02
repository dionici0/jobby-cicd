import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { encodeId } from "@/lib/hash";
import { huellaImagen } from "@/lib/imagenes/imagenesEmpresa";

const mocks = vi.hoisted(() => ({ empresa: vi.fn(), usuario: vi.fn(), sesion: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { empresa: { findUnique: mocks.empresa }, user: { findUnique: mocks.usuario } } }));
vi.mock("@/lib/session", () => ({ getSession: mocks.sesion }));

import { GET } from "./route";

const BYTES = Buffer.from("logo de prueba");
const LOGO = `data:image/jpeg;base64,${BYTES.toString("base64")}`;
const empresa = (cambios: Record<string, unknown> = {}) => ({
    usuarioId: 40, logo_url: LOGO, banner_url: null, fotos_empresa: [LOGO],
    estatus_verificacion: "APROBADA", usuario: { estadoCuenta: "ACTIVA" }, ...cambios,
});
const pedir = (imagen: string, id = encodeId(9), v = huellaImagen(LOGO)) =>
    GET(new NextRequest(`http://localhost/api/imagenes/empresa/${id}/${imagen}?v=${v}`), { params: Promise.resolve({ id, imagen }) });

beforeEach(() => {
    vi.resetAllMocks();
    mocks.sesion.mockResolvedValue(null);
});

describe("GET /api/imagenes/empresa/[id]/[imagen] (HZ-133)", () => {
    it("HZ-133 la imagen de una empresa que se muestra la ve cualquiera, con caché pública", async () => {
        mocks.empresa.mockResolvedValue(empresa());
        const respuesta = await pedir("logo");

        expect(respuesta.status).toBe(200);
        expect(respuesta.headers.get("Content-Type")).toBe("image/jpeg");
        expect(respuesta.headers.get("Cache-Control")).toBe("public, max-age=86400, s-maxage=3600");
        expect(respuesta.headers.get("X-Content-Type-Options")).toBe("nosniff");
        expect(Buffer.from(await respuesta.arrayBuffer())).toEqual(BYTES);
        // Solo lee la columna pedida: el logo no arrastra el banner ni las fotos
        expect(mocks.empresa).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 9 }, select: expect.objectContaining({ logo_url: true, banner_url: false, fotos_empresa: false }),
        }));
    });

    it("HZ-133 una dirección vieja (otra huella) recibe la imagen actual sin guardarla en caché", async () => {
        mocks.empresa.mockResolvedValue(empresa());
        const respuesta = await pedir("logo", encodeId(9), "huellavieja1");
        expect(respuesta.status).toBe(200);
        expect(respuesta.headers.get("Cache-Control")).toBe("no-store");
    });

    it("RN-GEN-05 la de una empresa que no se muestra no la ve nadie más, sin caché para no fijar el 404", async () => {
        mocks.empresa.mockResolvedValue(empresa({ estatus_verificacion: "PENDIENTE" }));
        const respuesta = await pedir("logo");
        expect(respuesta.status).toBe(404);
        expect(respuesta.headers.get("Cache-Control")).toBe("no-store");

        mocks.sesion.mockResolvedValue({ userId: 77 });
        mocks.usuario.mockResolvedValue({ rol: "ESTUDIANTE", estadoCuenta: "ACTIVA" });
        for (const cambios of [
            { usuario: { estadoCuenta: "DESACTIVADA" } }, { usuario: { estadoCuenta: "BAJA_SOLICITADA" } },
            { estatus_verificacion: "SUSPENDIDA" }, { estatus_verificacion: "RECHAZADA" }, { estatus_verificacion: "REQUIERE_CAMBIOS" },
        ]) {
            mocks.empresa.mockResolvedValue(empresa(cambios));
            expect((await pedir("logo")).status, JSON.stringify(cambios)).toBe(404);
        }
    });

    it("RN-EMP-14 la propia empresa y un admin activo la ven aunque no se muestre, con caché privada", async () => {
        mocks.empresa.mockResolvedValue(empresa({ estatus_verificacion: "PENDIENTE" }));
        mocks.sesion.mockResolvedValue({ userId: 40 });
        const propia = await pedir("foto-0");
        expect(propia.status).toBe(200);
        expect(propia.headers.get("Cache-Control")).toBe("private, max-age=3600");

        mocks.sesion.mockResolvedValue({ userId: 1 });
        mocks.usuario.mockResolvedValue({ rol: "ADMIN", estadoCuenta: "ACTIVA" });
        expect((await pedir("logo")).status).toBe(200);

        mocks.usuario.mockResolvedValue({ rol: "ADMIN", estadoCuenta: "DESACTIVADA" });
        expect((await pedir("logo")).status).toBe(404);
    });

    it("un id que no es de Joby, una imagen que no existe o un formato que Joby no guarda dan 404", async () => {
        expect((await pedir("logo", "@@@")).status).toBe(404);
        // Un número que no cabe en un id de la base, o una imagen que no existe, no llegan a consultar
        expect((await pedir("logo", "99999999999")).status).toBe(404);
        expect((await pedir("constancia")).status).toBe(404);
        expect(mocks.empresa).not.toHaveBeenCalled();

        mocks.empresa.mockResolvedValue(null);
        expect((await pedir("logo")).status).toBe(404);

        mocks.empresa.mockResolvedValue(empresa({ banner_url: "data:image/svg+xml;base64,PHN2Zz4=" }));
        expect((await pedir("banner")).status).toBe(404);
        expect((await pedir("foto-5")).status).toBe(404);
    });
});
