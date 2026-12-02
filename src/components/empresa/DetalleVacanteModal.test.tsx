// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VacanteItemConPostulaciones } from "@/actions/vacantes";

const mocks = vi.hoisted(() => ({
    cambiar: vi.fn(),
    cerrar: vi.fn(),
    eliminar: vi.fn(),
    onClose: vi.fn(),
    onUpdate: vi.fn(),
    onExtender: vi.fn(),
}));

vi.mock("@/actions/vacantes", () => ({
    cambiarEstatusVacanteAction: mocks.cambiar,
    cerrarVacanteAction: mocks.cerrar,
    eliminarVacanteAction: mocks.eliminar,
}));
vi.mock("@/components/CompartirVacanteModal", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import DetalleVacanteModal from "./DetalleVacanteModal";

const vacante: VacanteItemConPostulaciones = {
    id: 10,
    empresaId: 2,
    titulo: "Desarrollador de software",
    descripcion: "Desarrollo de aplicaciones web para la empresa.",
    tipo_contrato: "TIEMPO_COMPLETO",
    modalidad: "PRESENCIAL",
    estado: "Quintana Roo",
    municipio: "Chetumal",
    horario: "09:00 - 17:00",
    habilidades_req: ["React"],
    idiomas_req: ["Ingles"],
    sueldo_min: 10000,
    sueldo_max: 15000,
    estatus: "ABIERTA",
    fecha_limite: new Date("2026-11-01T12:00:00Z"),
    cerrada_en: null,
    procesoConcluidoAt: null,
    causaConclusion: null,
    createdAt: new Date("2026-10-01T12:00:00Z"),
    postulantes: 0,
    eliminable: true,
    retiro: null,
};
const callbacks = { onClose: mocks.onClose, onUpdate: mocks.onUpdate, onExtender: mocks.onExtender,
    puedeCerrarVacante: true, puedeGestionarVacante: true };
const estatus: VacanteItemConPostulaciones["estatus"][] = ["ABIERTA", "PAUSADA", "VENCIDA", "CERRADA"];

beforeEach(() => {
    vi.resetAllMocks();
    mocks.cambiar.mockResolvedValue({ success: true, message: "Actualizada" });
    mocks.cerrar.mockResolvedValue({ success: true, message: "Cerrada" });
    mocks.eliminar.mockResolvedValue({ success: true, message: "Eliminada" });
});

describe("DetalleVacanteModal", () => {
    it.each(estatus)("RN-VAC-06 una vacante %s sin concluir tiene Pausar o Reactivar y Cerrar vacante, sin Cerrar recepción", (estado) => {
        // `eliminable` lo calcula la página con la revisión del servidor: una vacante CERRADA nunca lo es
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: estado, eliminable: estado !== "CERRADA" }} {...callbacks} />);
        expect(screen.queryByRole("button", { name: "Pausar" }) !== null).toBe(estado === "ABIERTA");
        expect(screen.queryByRole("button", { name: "Reactivar" }) !== null).toBe(estado === "PAUSADA");
        expect(screen.queryByRole("button", { name: "Extender convocatoria" }) !== null).toBe(estado === "VENCIDA");
        expect(screen.queryByRole("button", { name: "Eliminar Vacante" }) !== null).toBe(estado !== "CERRADA");
        expect(screen.queryByRole("button", { name: "Cerrar recepción" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Concluir selección" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Cerrar vacante" })).toBeEnabled();
    });

    it.each(estatus)("bloquea cambios y borrado con conclusion formal aunque el estatus sea %s", (estado) => {
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: estado, procesoConcluidoAt: new Date(), eliminable: false }} {...callbacks} />);
        for (const name of ["Pausar", "Reactivar", "Extender convocatoria", "Eliminar Vacante", "Cerrar vacante"]) {
            expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
        }
        expect(screen.getByRole("button", { name: "Código QR" })).toBeEnabled();
        expect(mocks.cambiar).not.toHaveBeenCalled();
        expect(mocks.cerrar).not.toHaveBeenCalled();
        expect(mocks.eliminar).not.toHaveBeenCalled();
        expect(mocks.onExtender).not.toHaveBeenCalled();
    });

    it("RN-VAC-12 una vacante que retiró la escuela lo dice con el motivo y no se puede gestionar", () => {
        render(<DetalleVacanteModal vacante={{
            ...vacante, estatus: "CERRADA", procesoConcluidoAt: new Date(), causaConclusion: "RETIRADA_ESCUELA", eliminable: false,
            retiro: { motivo: "La oferta pedía un pago a los candidatos." },
        }} {...callbacks} />);
        expect(screen.getByText(/La escuela retiró esta vacante/)).toBeInTheDocument();
        expect(screen.getByText("Motivo: La oferta pedía un pago a los candidatos.")).toBeInTheDocument();
        expect(screen.queryByText("Vacante cerrada: ya no recibe postulaciones ni se puede reabrir.")).not.toBeInTheDocument();
        for (const name of ["Pausar", "Reactivar", "Extender convocatoria", "Eliminar Vacante", "Cerrar vacante"]) {
            expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
        }
    });

    it("una vacante cerrada por la empresa no menciona a la escuela", () => {
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: "CERRADA", procesoConcluidoAt: new Date(), causaConclusion: "CANCELADA_EMPRESA", eliminable: false }} {...callbacks} />);
        expect(screen.getByText("Vacante cerrada: ya no recibe postulaciones ni se puede reabrir.")).toBeInTheDocument();
        expect(screen.queryByText(/La escuela retiró/)).not.toBeInTheDocument();
    });

    it.each([
        [{ sueldo_min: 10000, sueldo_max: null }, /Desde \$10[.,]000/],
        [{ sueldo_min: null, sueldo_max: 15000 }, /Hasta \$15[.,]000/],
        [{ sueldo_min: 10000, sueldo_max: 15000 }, /\$10[.,]000 - \$15[.,]000/],
    ])("muestra sueldos parciales como Desde o Hasta %j", (sueldo, texto) => {
        render(<DetalleVacanteModal vacante={{ ...vacante, ...sueldo }} {...callbacks} />);
        expect(screen.getByText(texto)).toBeInTheDocument();
    });

    it("DEC-025 el detalle ya no muestra plazas disponibles", () => {
        render(<DetalleVacanteModal vacante={vacante} {...callbacks} />);
        expect(screen.queryByText(/plazas? disponibles?/i)).not.toBeInTheDocument();
    });

    it("muestra aviso cuando no hay sueldo", () => {
        render(<DetalleVacanteModal vacante={{ ...vacante, sueldo_min: null, sueldo_max: null }} {...callbacks} />);
        expect(screen.getByText("Sueldo no mostrado")).toBeInTheDocument();
    });

    it("RN-VAC-08 sin la revisión del servidor (p. ej. adjunta a una publicación del muro) no ofrece eliminar", () => {
        render(<DetalleVacanteModal vacante={{ ...vacante, eliminable: false }} {...callbacks} />);
        expect(screen.queryByRole("button", { name: "Eliminar Vacante" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Pausar" })).toBeEnabled();
    });

    it.each(["ABIERTA", "PAUSADA", "VENCIDA"] as const)("RN-VAC-01 a una empresa no aprobada no le ofrece eliminar, reactivar ni extender una vacante %s; pausar sí", (estado) => {
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: estado }} {...callbacks} puedeGestionarVacante={false} puedeCerrarVacante={false} />);
        for (const name of ["Eliminar Vacante", "Reactivar", "Extender convocatoria", "Cerrar vacante"]) {
            expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
        }
        expect(screen.queryByRole("button", { name: "Pausar" }) !== null).toBe(estado === "ABIERTA");
    });

    it("RN-VAC-01 una vacante vencida solo invita a extenderla si la empresa puede hacerlo", () => {
        const vencida = { ...vacante, estatus: "VENCIDA" as const };
        const { rerender } = render(<DetalleVacanteModal vacante={vencida} {...callbacks} />);
        expect(screen.getByText(/Puedes extenderla o continuar/)).toBeInTheDocument();
        rerender(<DetalleVacanteModal vacante={vencida} {...callbacks} puedeGestionarVacante={false} />);
        expect(screen.getByText("La recepción venció. Puedes continuar la selección de los candidatos recibidos.")).toBeInTheDocument();
        expect(screen.queryByText(/extenderla/)).not.toBeInTheDocument();
    });

    it("RN-VAC-01 sin el permiso, por omisión, tampoco ofrece eliminar", () => {
        render(<DetalleVacanteModal vacante={vacante} onClose={mocks.onClose} onUpdate={mocks.onUpdate} />);
        expect(screen.queryByRole("button", { name: "Eliminar Vacante" })).not.toBeInTheDocument();
    });

    it("retira la confirmación de borrado si las props pasan a concluida sin despachar acciones", () => {
        const { rerender } = render(<DetalleVacanteModal vacante={vacante} {...callbacks} />);
        fireEvent.click(screen.getByRole("button", { name: "Eliminar Vacante" }));
        expect(screen.getByRole("button", { name: "SÍ, BORRAR" })).toBeInTheDocument();

        rerender(<DetalleVacanteModal vacante={{ ...vacante, procesoConcluidoAt: new Date(), eliminable: false }} {...callbacks} />);
        expect(screen.queryByText("¿CONFIRMAS ELIMINAR?")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "SÍ, BORRAR" })).not.toBeInTheDocument();
        expect(mocks.cambiar).not.toHaveBeenCalled();
        expect(mocks.cerrar).not.toHaveBeenCalled();
        expect(mocks.eliminar).not.toHaveBeenCalled();
        expect(mocks.onExtender).not.toHaveBeenCalled();
    });

    it("retira la confirmacion de borrado si llegan postulaciones", () => {
        const { rerender } = render(<DetalleVacanteModal vacante={vacante} {...callbacks} />);
        fireEvent.click(screen.getByRole("button", { name: "Eliminar Vacante" }));
        rerender(<DetalleVacanteModal vacante={{ ...vacante, postulantes: 1, eliminable: false }} {...callbacks} />);
        expect(screen.queryByRole("button", { name: "SÍ, BORRAR" })).not.toBeInTheDocument();
        expect(mocks.eliminar).not.toHaveBeenCalled();
    });

    it("permite borrar una vacante abierta sin historial tras confirmar", async () => {
        render(<DetalleVacanteModal vacante={vacante} {...callbacks} />);
        fireEvent.click(screen.getByRole("button", { name: "Eliminar Vacante" }));
        fireEvent.click(screen.getByRole("button", { name: "SÍ, BORRAR" }));
        await waitFor(() => expect(mocks.onUpdate).toHaveBeenCalledOnce());
        expect(mocks.eliminar).toHaveBeenCalledExactlyOnceWith(vacante.id);
        expect(mocks.onClose).toHaveBeenCalledOnce();
    });

    it.each([vacante, { ...vacante, estatus: "CERRADA" as const, cerrada_en: new Date() }])(
        "RN-VAC-06 Cerrar vacante pide confirmación, explica que es definitivo y qué reciben los pendientes (%#)", async (fila) => {
            render(<DetalleVacanteModal vacante={fila} {...callbacks} />);
            fireEvent.click(screen.getByRole("button", { name: "Cerrar vacante" }));
            const confirmacion = screen.getByRole("alertdialog");
            expect(confirmacion).toHaveTextContent("es definitivo");
            expect(confirmacion).toHaveTextContent("menos de 5 minutos");
            expect(confirmacion).toHaveTextContent("«No seleccionada»");
            expect(mocks.cerrar).not.toHaveBeenCalled();
            fireEvent.click(screen.getByRole("button", { name: "Sí, cerrar vacante" }));
            await waitFor(() => expect(mocks.onUpdate).toHaveBeenCalledOnce());
            expect(mocks.cerrar).toHaveBeenCalledExactlyOnceWith(vacante.id);
            expect(mocks.onClose).toHaveBeenCalledOnce();
        });

    it("RN-VAC-06 una vacante con la recepción cerrada sin concluir pide cerrarla para responder a los pendientes", () => {
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: "CERRADA", cerrada_en: new Date() }} {...callbacks} />);
        expect(screen.getByText(/Ciérrala para dar respuesta a los candidatos pendientes/)).toBeInTheDocument();
    });

    it("RN-VAC-06 sin permiso de la empresa no aparece Cerrar vacante, tampoco por omisión", () => {
        const { rerender } = render(<DetalleVacanteModal vacante={vacante} {...callbacks} puedeCerrarVacante={false} />);
        expect(screen.queryByRole("button", { name: "Cerrar vacante" })).not.toBeInTheDocument();
        rerender(<DetalleVacanteModal vacante={vacante} onClose={mocks.onClose} onUpdate={mocks.onUpdate} onExtender={mocks.onExtender} />);
        expect(screen.queryByRole("button", { name: "Cerrar vacante" })).not.toBeInTheDocument();
    });

    it("RN-VAC-06 sin permiso, una vacante con la recepción cerrada no pide cerrarla", () => {
        render(<DetalleVacanteModal vacante={{ ...vacante, estatus: "CERRADA", cerrada_en: new Date() }} {...callbacks} puedeCerrarVacante={false} />);
        expect(screen.getByText("Esta vacante ya no recibe postulaciones.")).toBeInTheDocument();
        expect(screen.queryByText(/Ciérrala/)).not.toBeInTheDocument();
    });

    it.each(["concluida", "sin permiso"])("retira la confirmación de cierre con props nuevas: %s", (caso) => {
        const { rerender } = render(<DetalleVacanteModal vacante={vacante} {...callbacks} />);
        fireEvent.click(screen.getByRole("button", { name: "Cerrar vacante" }));
        expect(screen.getByRole("alertdialog")).toBeInTheDocument();
        rerender(<DetalleVacanteModal vacante={{ ...vacante, procesoConcluidoAt: caso === "concluida" ? new Date() : null }}
            {...callbacks} puedeCerrarVacante={caso !== "sin permiso"} />);
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Cerrar vacante" })).not.toBeInTheDocument();
        expect(mocks.cerrar).not.toHaveBeenCalled();
    });
});
