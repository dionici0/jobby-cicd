import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    contarVacantes: vi.fn(),
    findVacantes: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: { vacante: { count: mocks.contarVacantes, findMany: mocks.findVacantes } },
}));

import { GET } from "./route";

describe("GET /api/vacantes", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.contarVacantes.mockResolvedValue(0);
        mocks.findVacantes.mockResolvedValue([]);
    });

    it("RN-GEN-05: solo lista vacantes abiertas de empresas aprobadas con la cuenta activa", async () => {
        const respuesta = await GET(new NextRequest("http://localhost/api/vacantes?search=dev&modalidad=remoto"));

        expect(respuesta.status).toBe(200);
        const { where } = mocks.findVacantes.mock.calls[0][0];
        expect(where.AND[0]).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        // La búsqueda libre sigue en su propio elemento del AND, sin pisar el filtro de visibilidad.
        expect(where.AND).toEqual(expect.arrayContaining([
            expect.objectContaining({ OR: expect.any(Array) }),
            { modalidad: "REMOTO" },
        ]));
        expect(mocks.contarVacantes).toHaveBeenCalledWith({ where });
    });
});
