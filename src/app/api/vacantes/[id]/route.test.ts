import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { EstadoCuenta, EstatusEmpresa, EstatusVacante } from "@prisma/client";
import { encodeId } from "@/lib/hash";

const mocks = vi.hoisted(() => ({ findVacante: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { vacante: { findUnique: mocks.findVacante } } }));

import { GET } from "./route";

const VACANTE_ID = 5;

function vacanteFixture(estadoCuenta: EstadoCuenta) {
    return {
        id: VACANTE_ID,
        empresaId: 4,
        titulo: "Desarrollador",
        descripcion: "",
        tipo_contrato: "ESTADIA",
        modalidad: "REMOTO",
        estado: null,
        municipio: null,
        habilidades_req: [],
        idiomas_req: [],
        sueldo_min: null,
        sueldo_max: null,
        horario: null,
        numPosiciones: 1,
        estatus: EstatusVacante.ABIERTA,
        fecha_limite: null,
        createdAt: new Date("2026-10-01T12:00:00.000Z"),
        empresa: {
            id: 4,
            nombre_comercial: "Empresa",
            logo_url: null,
            municipio: null,
            estado: null,
            estatus_verificacion: EstatusEmpresa.APROBADA,
            usuario: { estadoCuenta },
        },
    };
}

function pedir() {
    return GET(new NextRequest(`http://localhost/api/vacantes/${encodeId(VACANTE_ID)}`), {
        params: Promise.resolve({ id: encodeId(VACANTE_ID) }),
    });
}

describe("GET /api/vacantes/[id]", () => {
    beforeEach(() => vi.clearAllMocks());

    it("RN-GEN-05: lee el estado de la cuenta de la empresa", async () => {
        mocks.findVacante.mockResolvedValue(vacanteFixture(EstadoCuenta.ACTIVA));

        await pedir();

        const { include } = mocks.findVacante.mock.calls[0][0];
        expect(include.empresa.select).toMatchObject({
            estatus_verificacion: true,
            usuario: { select: { estadoCuenta: true } },
        });
    });

    it.each([EstadoCuenta.DESACTIVADA, EstadoCuenta.BAJA_SOLICITADA, EstadoCuenta.PENDIENTE])(
        "RN-GEN-05: responde 404 si la cuenta de la empresa está %s",
        async (estado) => {
            mocks.findVacante.mockResolvedValue(vacanteFixture(estado));

            const respuesta = await pedir();

            expect(respuesta.status).toBe(404);
        },
    );

    it("RN-GEN-05: devuelve la vacante de una empresa aprobada y activa, sin exponer su cuenta", async () => {
        mocks.findVacante.mockResolvedValue(vacanteFixture(EstadoCuenta.ACTIVA));

        const respuesta = await pedir();

        expect(respuesta.status).toBe(200);
        const cuerpo = await respuesta.json();
        expect(cuerpo.data.empresa).not.toHaveProperty("usuario");
    });
});
