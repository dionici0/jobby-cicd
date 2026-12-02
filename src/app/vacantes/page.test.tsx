import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPRESA_VISIBLE } from "@/lib/cuentas/visibilidad";

const mocks = vi.hoisted(() => ({
    contarVacantes: vi.fn(),
    findVacantes: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: { vacante: { count: mocks.contarVacantes, findMany: mocks.findVacantes } },
}));

import VacantesPublicasPage, { metadata } from "./page";

describe("/vacantes (lista pública)", () => {
    it("RN-VAC-03 el catálogo pide a los buscadores no indexarlo (noindex)", () => {
        expect(metadata.robots).toEqual({ index: false });
    });

    beforeEach(() => {
        vi.clearAllMocks();
        mocks.contarVacantes.mockResolvedValue(0);
        mocks.findVacantes.mockResolvedValue([]);
    });

    it("RN-GEN-05: solo lista vacantes de empresas aprobadas con la cuenta activa, también al buscar", async () => {
        await VacantesPublicasPage({ searchParams: Promise.resolve({ q: "dev" }) });

        const { where } = mocks.findVacantes.mock.calls[0][0];
        expect(where.AND[0]).toMatchObject({ estatus: "ABIERTA", empresa: EMPRESA_VISIBLE });
        expect(where.AND).toHaveLength(2); // la búsqueda va aparte y no pisa la visibilidad
        expect(mocks.contarVacantes).toHaveBeenCalledWith({ where });
    });

    it("HZ-118 «Publicada» dice el día de Chetumal, aunque en UTC ya sea el siguiente; el cierre sigue siendo de calendario", async () => {
        mocks.contarVacantes.mockResolvedValue(1);
        mocks.findVacantes.mockResolvedValue([{
            id: 7, titulo: "Barista", descripcion: "Café", modalidad: "PRESENCIAL", tipo_contrato: "MEDIO_TIEMPO",
            municipio: "Othón P. Blanco", estado: "Quintana Roo",
            // Cierre: el 15 de diciembre, guardado a medianoche UTC. Publicada: el 26 a las 22:00 de Chetumal
            fecha_limite: new Date("2026-12-15T00:00:00Z"), createdAt: new Date("2026-11-27T03:00:00Z"),
            empresa: { id: 2, nombre_comercial: "Café Bacalar", logo_url: null, municipio: null, estado: null },
        }]);

        const html = renderToStaticMarkup(await VacantesPublicasPage({ searchParams: Promise.resolve({}) }));

        expect(html).toMatch(/Publicada (<!-- -->)?26 nov 2026/);
        expect(html).toMatch(/Cierra (<!-- -->)?15 dic 2026/);
    });

    it("HZ-133 el logo va por su dirección: el HTML ya no lleva la imagen en base64", async () => {
        const logo = `data:image/jpeg;base64,${Buffer.from("logo de prueba").toString("base64")}`;
        mocks.contarVacantes.mockResolvedValue(1);
        mocks.findVacantes.mockResolvedValue([{
            id: 7, titulo: "Barista", descripcion: "Café", modalidad: "PRESENCIAL", tipo_contrato: "MEDIO_TIEMPO",
            municipio: null, estado: null, fecha_limite: null, createdAt: new Date("2026-11-27T03:00:00Z"),
            empresa: { id: 2, nombre_comercial: "Café Bacalar", logo_url: logo, municipio: null, estado: null },
        }]);

        const html = renderToStaticMarkup(await VacantesPublicasPage({ searchParams: Promise.resolve({}) }));

        expect(html).toMatch(/<img src="\/api\/imagenes\/empresa\/[^/"]+\/logo\?v=[0-9a-f]{12}"/);
        expect(html).not.toContain("data:image");
    });
});
