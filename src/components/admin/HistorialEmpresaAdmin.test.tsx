import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ historial: vi.fn() }));
vi.mock("@/lib/empresas/historialEmpresa", () => ({ historialEmpresa: mocks.historial }));

import HistorialEmpresaAdmin from "./HistorialEmpresaAdmin";

describe("HistorialEmpresaAdmin (RN-EMP-12, RN-EMP-16)", () => {
    it("RN-EMP-16 muestra cada cambio con quién y el motivo", async () => {
        mocks.historial.mockResolvedValue([
            { id: 1, fecha: new Date("2026-11-18T16:00:00Z"), quien: "Laura Díaz", titulo: "Cambio de nombre comercial", detalle: "Uno → Dos", motivo: "Cambió de marca" },
        ]);
        const html = renderToStaticMarkup(await HistorialEmpresaAdmin({ empresaId: 19 }));
        expect(mocks.historial).toHaveBeenCalledWith(19);
        expect(html).toContain("Cambio de nombre comercial");
        expect(html).toContain("Uno → Dos");
        expect(html).toContain("Motivo: Cambió de marca");
        expect(html).toContain("Laura Díaz");
        expect(html).toContain("18 nov 2026, 11:00");
    });

    it("sin registros lo dice", async () => {
        mocks.historial.mockResolvedValue([]);
        expect(renderToStaticMarkup(await HistorialEmpresaAdmin({ empresaId: 19 }))).toContain("Todavía no hay movimientos");
    });
});
