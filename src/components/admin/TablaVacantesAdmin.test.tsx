import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EstatusVacante } from "@prisma/client";
import type { FilaVacanteAdmin } from "@/lib/vacantesAdmin";

vi.mock("./RetirarVacanteBoton", () => ({
    default: ({ vacanteId }: { vacanteId: number }) => <button data-retirar={vacanteId}>Retirar</button>,
}));

import TablaVacantesAdmin from "./TablaVacantesAdmin";

function fila(id: number, cambios: Partial<FilaVacanteAdmin> = {}): FilaVacanteAdmin {
    return {
        id, titulo: `Vacante ${id}`, estatus: EstatusVacante.ABIERTA, etiquetaEstatus: "Abierta", publicada: "1 nov 2026",
        fechaLimite: null, empresa: { id: 4, nombre: "Empresa Uno" }, pendientes: 2, retirable: true, retiro: null, ...cambios,
    };
}

describe("TablaVacantesAdmin (RN-ADM-06, RN-VAC-12)", () => {
    it("RN-VAC-12 «Retirar» solo aparece en las vacantes sin concluir; la retirada dice por qué", () => {
        const html = renderToStaticMarkup(<TablaVacantesAdmin vacio="Nada" puedeRetirar vacantes={[
            fila(1),
            fila(2, { estatus: EstatusVacante.CERRADA, etiquetaEstatus: "Cerrada", retirable: false, retiro: { motivo: "Oferta engañosa" } }),
        ]} />);
        expect(html).toContain('data-retirar="1"');
        expect(html).not.toContain('data-retirar="2"');
        expect(html).toContain("Retirada por la escuela: Oferta engañosa");
        expect(html).toContain('href="/admin/empresas/4"');
    });

    it("RN-ADM-06 sin el permiso de retirar no muestra el botón", () => {
        expect(renderToStaticMarkup(<TablaVacantesAdmin vacio="Nada" puedeRetirar={false} vacantes={[fila(1)]} />)).not.toContain("data-retirar");
    });

    it("en la ficha de la empresa no repite la columna de la empresa; sin vacantes muestra el texto vacío", () => {
        expect(renderToStaticMarkup(<TablaVacantesAdmin vacio="Nada" puedeRetirar mostrarEmpresa={false} vacantes={[fila(1)]} />)).not.toContain("/admin/empresas/4");
        expect(renderToStaticMarkup(<TablaVacantesAdmin vacio="Sin vacantes aquí" puedeRetirar vacantes={[]} />)).toContain("Sin vacantes aquí");
    });
});
