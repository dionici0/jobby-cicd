// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusEmpresa, EstatusVacante } from "@prisma/client";
import type { VacanteEmpresaDTO } from "@/lib/vacanteEmpresa";

const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/lib/utils/hash", () => ({ encodeId: (id: number) => `hash-${id}` }));
vi.mock("./FormularioVacante", () => ({
    default: ({ vacanteAEditar }: { vacanteAEditar?: { id: number } | null }) => (
        <div role="dialog" aria-label="Formulario" data-editar={vacanteAEditar?.id ?? "nueva"} />
    ),
}));
vi.mock("./DetalleVacanteModal", () => ({
    default: ({ vacante, puedeGestionarVacante, onExtender }: { vacante: { id: number }; puedeGestionarVacante?: boolean; onExtender?: () => void }) => (
        <div role="dialog" aria-label="Detalle" data-id={vacante.id} data-gestionar={String(Boolean(puedeGestionarVacante))}
            data-extender={String(Boolean(onExtender))} />
    ),
}));
vi.mock("./ExtenderVacanteModal", () => ({
    default: () => <div role="dialog" aria-label="Extender" />,
}));

import VacantesClient from "./VacantesClient";
import { avisoVacantesEmpresa, permisosEmpresa } from "@/lib/empresas/permisosEmpresa";

type Props = ComponentProps<typeof VacantesClient>;
const vacante: VacanteEmpresaDTO = {
    id: 5, empresaId: 4, titulo: "Desarrollo", descripcion: "Descripcion suficientemente detallada",
    tipo_contrato: "ESTADIA", modalidad: "REMOTO", estado: "Quintana Roo", municipio: "Chetumal",
    horario: null, habilidades_req: ["React"], idiomas_req: [], sueldo_min: null, sueldo_max: null,
    estatus: EstatusVacante.ABIERTA, fecha_limite: new Date("2099-06-20T12:00:00Z"),
    cerrada_en: null, procesoConcluidoAt: null, causaConclusion: null,
    createdAt: new Date("2026-01-01T12:00:00Z"), postulantes: 0, eliminable: true, retiro: null,
};
/** Lo que la página calcula en el servidor para una empresa en ese estado. */
function segunEstado(estatus: EstatusEmpresa, primeraAprobacionAt: Date | null = null) {
    const empresa = { estatus_verificacion: estatus, primeraAprobacionAt };
    return { permisos: permisosEmpresa(empresa), aviso: avisoVacantesEmpresa(empresa) };
}
const YA_APROBADA = new Date("2026-01-01T12:00:00Z");
const props: Props = {
    vacantes: [vacante], totalVacantes: 1, ...segunEstado(EstatusEmpresa.APROBADA), filtroTab: "activas", opcionesHabilidades: [],
};

beforeEach(() => vi.resetAllMocks());

describe("VacantesClient", () => {
    it("usa las props como fuente de verdad sin copiar registros", () => {
        const { rerender } = render(<VacantesClient {...props} />);
        expect(screen.getByText("Desarrollo")).toBeInTheDocument();
        rerender(<VacantesClient {...props} vacantes={[{ ...vacante, titulo: "Actualizada" }]} />);
        expect(screen.getByText("Actualizada")).toBeInTheDocument();
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("navega por pestanas con searchParams y marca la activa", () => {
        render(<VacantesClient {...props} />);
        expect(screen.getByRole("link", { name: "Vencidas" })).toHaveAttribute("href", "/empresa/vacantes?tab=vencidas");
        expect(screen.getByRole("link", { name: "Activas" })).toHaveAttribute("href", "/empresa/vacantes");
        expect(screen.getByRole("link", { name: "Activas" })).toHaveAttribute("aria-current", "page");
    });

    it("abre detalle y edicion por identificador", () => {
        render(<VacantesClient {...props} />);
        fireEvent.click(screen.getByRole("button", { name: "Ver detalles" }));
        expect(screen.getByRole("dialog", { name: "Detalle" })).toHaveAttribute("data-id", "5");
        fireEvent.click(screen.getAllByRole("button", { name: "Editar vacante" })[0]);
        expect(screen.getByRole("dialog", { name: "Formulario" })).toHaveAttribute("data-editar", "5");
    });

    it("diferencia ausencia total y categoria vacia", () => {
        const { rerender } = render(<VacantesClient {...props} vacantes={[]} />);
        expect(screen.getByText("No hay vacantes en esta categoría.")).toBeInTheDocument();
        rerender(<VacantesClient {...props} vacantes={[]} totalVacantes={0} />);
        expect(screen.getByText("No tienes vacantes publicadas")).toBeInTheDocument();
    });

    it("bloquea crear y avisa cuando la empresa no esta aprobada", () => {
        render(<VacantesClient {...props} {...segunEstado(EstatusEmpresa.PENDIENTE)} />);
        expect(screen.getByText("Tu solicitud está en revisión")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Crear Nueva Vacante" })).toBeDisabled();
    });

    it("HZ-54 el aviso de la suspendida ya no dice que su cuenta está en revisión y oculta «Candidatos» (RN-EMP-07)", () => {
        render(<VacantesClient {...props} {...segunEstado(EstatusEmpresa.SUSPENDIDA, YA_APROBADA)} />);
        expect(screen.getByText("Tu cuenta está suspendida")).toBeInTheDocument();
        expect(screen.getByText(/no puedes ver a tus candidatos. Si la suspensión no se levanta en 30 días, tus vacantes se cerrarán/)).toBeInTheDocument();
        expect(screen.queryByText(/siendo revisada/)).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Candidatos" })).not.toBeInTheDocument();
    });

    it("RN-POS-06 en correcciones ve a sus candidatos y su aviso dice qué puede hacer", () => {
        render(<VacantesClient {...props} {...segunEstado(EstatusEmpresa.REQUIERE_CAMBIOS, YA_APROBADA)} />);
        expect(screen.getByText("Tus vacantes están pausadas")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Candidatos" })).toHaveAttribute("href", "/empresa/candidatos/hash-5");
    });

    it.each([EstatusEmpresa.REQUIERE_CAMBIOS, EstatusEmpresa.SUSPENDIDA])("RN-VAC-01 a una empresa %s no le ofrece el lápiz ni extender, y el detalle no gestiona", (estatus) => {
        const vencida = { ...vacante, id: 6, estatus: EstatusVacante.VENCIDA, fecha_limite: new Date("2020-01-01T00:00:00Z") };
        render(<VacantesClient {...props} vacantes={[vacante, vencida]} {...segunEstado(estatus, YA_APROBADA)} />);
        expect(screen.queryByRole("button", { name: "Editar vacante" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Extender convocatoria" })).not.toBeInTheDocument();
        fireEvent.click(screen.getAllByRole("button", { name: "Ver detalles" })[1]);
        expect(screen.getByRole("dialog", { name: "Detalle" })).toHaveAttribute("data-gestionar", "false");
        expect(screen.getByRole("dialog", { name: "Detalle" })).toHaveAttribute("data-extender", "false");
    });

    it("RN-VAC-01 a una empresa aprobada sí le ofrece editar y extender", () => {
        const vencida = { ...vacante, id: 6, estatus: EstatusVacante.VENCIDA, fecha_limite: new Date("2020-01-01T00:00:00Z") };
        render(<VacantesClient {...props} vacantes={[vacante, vencida]} />);
        expect(screen.getAllByRole("button", { name: "Editar vacante" }).length).toBeGreaterThan(0);
        expect(screen.getByRole("button", { name: "Extender convocatoria" })).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole("button", { name: "Ver detalles" })[1]);
        expect(screen.getByRole("dialog", { name: "Detalle" })).toHaveAttribute("data-gestionar", "true");
        expect(screen.getByRole("dialog", { name: "Detalle" })).toHaveAttribute("data-extender", "true");
    });
});
