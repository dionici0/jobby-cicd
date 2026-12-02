import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstadoCuenta, EstatusEmpresa } from "@prisma/client";

const mocks = vi.hoisted(() => ({ session: vi.fn(), usuario: vi.fn(), postulaciones: vi.fn(), postular: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({
    prisma: { user: { findUnique: mocks.usuario }, postulacion: { findMany: mocks.postulaciones } },
}));
vi.mock("@/actions/postulaciones", () => ({ postularVacanteAction: mocks.postular }));

import { GET, POST } from "./route";
import { AVISO_EMPRESA_EN_CORRECCIONES, AVISO_EMPRESA_SUSPENDIDA } from "@/lib/empresas/permisosEmpresa";

function postulacion(id: number, estadoCuenta: EstadoCuenta, estatus_verificacion: EstatusEmpresa = EstatusEmpresa.APROBADA, estatus = "ACEPTADA") {
    return {
        id, estatus, editableHasta: new Date("2026-10-01T12:05:00Z"), createdAt: new Date("2026-10-01T12:00:00Z"),
        vacante: {
            id: 3, titulo: "Practicas", modalidad: "REMOTO", tipo_contrato: "ESTADIA", estado: null, municipio: null,
            sueldo_min: null, sueldo_max: null, fecha_limite: null, estatus: "CERRADA",
            empresa: { id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", estatus_verificacion, usuario: { estadoCuenta } },
        },
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 9 });
    mocks.usuario.mockResolvedValue({ id: 9, rol: "ESTUDIANTE", estadoCuenta: "ACTIVA", estudiante: { id: 42 } });
});

describe("GET /api/v1/postulaciones (RN-GEN-05)", () => {
    it("RN-GEN-05 la app recibe a una empresa que ya no se muestra como Usuario no disponible, sin logo", async () => {
        mocks.postulaciones.mockResolvedValue([
            postulacion(1, EstadoCuenta.DESACTIVADA),
            postulacion(2, EstadoCuenta.ACTIVA, EstatusEmpresa.SUSPENDIDA),
            postulacion(3, EstadoCuenta.ACTIVA),
        ]);

        const respuesta = await GET(new Request("http://localhost/api/v1/postulaciones"));
        const { data } = await respuesta.json();

        expect(respuesta.status).toBe(200);
        expect(mocks.postulaciones.mock.calls[0][0].include.vacante.select.empresa.select).toMatchObject({
            estatus_verificacion: true, usuario: { select: { estadoCuenta: true } },
        });
        expect(data.map((p: { vacante: { empresa: unknown } }) => p.vacante.empresa)).toEqual([
            { id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false },
            { id: 4, nombre_comercial: "Usuario no disponible", logo_url: null, disponible: false },
            { id: 4, nombre_comercial: "Empresa Real", logo_url: "/logo.png", disponible: true },
        ]);
        expect(data[0]).toMatchObject({ id: 1, estatus: "ACEPTADA", vacante: { titulo: "Practicas" } });
    });
});

describe("GET /api/v1/postulaciones (RN-EMP-17)", () => {
    it("RN-EMP-17 la app recibe el mismo aviso neutro que la web, sin el motivo del admin (DEC-064)", async () => {
        const conMotivo = (fila: ReturnType<typeof postulacion>) =>
            ({ ...fila, vacante: { ...fila.vacante, empresa: { ...fila.vacante.empresa, motivo_rechazo: "Reporte de fraude" } } });
        mocks.postulaciones.mockResolvedValue([
            postulacion(1, EstadoCuenta.ACTIVA, EstatusEmpresa.REQUIERE_CAMBIOS, "ENVIADA"),
            postulacion(2, EstadoCuenta.ACTIVA, EstatusEmpresa.SUSPENDIDA, "VISTA"),
            postulacion(3, EstadoCuenta.ACTIVA, EstatusEmpresa.SUSPENDIDA, "RECHAZADA"),
            postulacion(4, EstadoCuenta.ACTIVA, EstatusEmpresa.APROBADA, "EN_REVISION"),
        ].map(conMotivo));
        const cuerpo = await (await GET(new Request("http://localhost/api/v1/postulaciones"))).json();
        const { data } = cuerpo;
        expect(JSON.stringify(cuerpo)).not.toContain("Reporte de fraude");
        expect(data.map((p: { avisoEmpresa: string | null }) => p.avisoEmpresa)).toEqual([
            AVISO_EMPRESA_EN_CORRECCIONES, AVISO_EMPRESA_SUSPENDIDA, null, null,
        ]);
    });
});

describe("POST /api/v1/postulaciones (RN-POS-16)", () => {
    beforeEach(() => mocks.postular.mockResolvedValue({ success: true, message: "ok" }));

    function formularioEnviado(): FormData {
        return mocks.postular.mock.calls[0][0] as FormData;
    }

    it("RN-POS-16 la app confirma los trámites de estadía en JSON y la acción lo recibe", async () => {
        const respuesta = await POST(new Request("http://localhost/api/v1/postulaciones", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ vacanteId: 3, opcionCV: "perfil", aceptaTramitesEstadia: true }),
        }));
        expect(respuesta.status).toBe(201);
        expect(formularioEnviado().get("aceptaTramitesEstadia")).toBe("true");
    });

    it("RN-POS-16 sin la confirmación, la acción no la recibe y decide ella (rechaza una estadía)", async () => {
        mocks.postular.mockResolvedValue({ error: "Confirma que completarás los trámites de estadía antes de iniciar con la empresa." });
        const respuesta = await POST(new Request("http://localhost/api/v1/postulaciones", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ vacanteId: 3, opcionCV: "perfil" }),
        }));
        expect(respuesta.status).toBe(400);
        expect(formularioEnviado().get("aceptaTramitesEstadia")).toBeNull();
    });

    it("RN-POS-16 si la casilla llega como texto en JSON, responde en español", async () => {
        const respuesta = await POST(new Request("http://localhost/api/v1/postulaciones", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ vacanteId: 3, aceptaTramitesEstadia: "sí" }),
        }));
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ error: "aceptaTramitesEstadia debe ser true o false." });
        expect(mocks.postular).not.toHaveBeenCalled();
    });

    it("RN-POS-16 en multipart acepta «on», lo que manda una casilla de formulario", async () => {
        const datos = new FormData();
        datos.set("vacanteId", "3");
        datos.set("aceptaTramitesEstadia", "on");
        await POST(new Request("http://localhost/api/v1/postulaciones", { method: "POST", body: datos }));
        expect(formularioEnviado().get("aceptaTramitesEstadia")).toBe("true");
    });

    it("RN-POS-16 en multipart también pasa la confirmación", async () => {
        const datos = new FormData();
        datos.set("vacanteId", "3");
        datos.set("opcionCV", "perfil");
        datos.set("aceptaTramitesEstadia", "true");
        await POST(new Request("http://localhost/api/v1/postulaciones", { method: "POST", body: datos }));
        expect(formularioEnviado().get("aceptaTramitesEstadia")).toBe("true");
    });
});

describe("POST /api/v1/postulaciones (RN-VAC-02)", () => {
    it("RN-VAC-02 la app recibe el mismo rechazo de la web cuando la vacante ya no recibe postulaciones", async () => {
        const rechazo = { error: "Esta convocatoria ya no acepta postulaciones (cerrada, pausada o vencida)." };
        mocks.postular.mockResolvedValue(rechazo);

        const respuesta = await POST(new Request("http://localhost/api/v1/postulaciones", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ vacanteId: 3, opcionCV: "perfil" }),
        }));

        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual(rechazo);
        expect((mocks.postular.mock.calls[0][0] as FormData).get("vacanteId")).toBe("3");
    });
});
