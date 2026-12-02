// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VacanteItemConPostulaciones } from "@/actions/vacantes";
import { getMaximaFechaCierreVacanteString, getMinimaFechaCierreVacanteString, textoRangoFechaCierre } from "@/lib/vacanteFechaLimite";
import { avisoCondicionesFijas, NOTA_CAMPO_BLOQUEADO } from "@/lib/vacanteCondiciones";
import { instanteDeFechaGuardada, hoyEnChetumal, sumarDias } from "@/lib/fechasChetumal";

const mocks = vi.hoisted(() => ({ crear: vi.fn(), editar: vi.fn(), onSuccess: vi.fn(), onCancel: vi.fn() }));
vi.mock("@/actions/vacantes", () => ({ crearVacanteAction: mocks.crear, editarVacanteAction: mocks.editar }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import FormularioVacante from "./FormularioVacante";

const fechaLimite = sumarDias(hoyEnChetumal(), 30);
const vacante: VacanteItemConPostulaciones = {
    id: 10, empresaId: 2, titulo: "Desarrollador de software", descripcion: "Desarrollo de aplicaciones web para la empresa.",
    tipo_contrato: "TIEMPO_COMPLETO", modalidad: "PRESENCIAL", estado: "Quintana Roo", municipio: "Othón P. Blanco",
    horario: "09:00 - 17:00", habilidades_req: ["React"], idiomas_req: [], sueldo_min: 10000, sueldo_max: 15000,
    estatus: "ABIERTA", fecha_limite: instanteDeFechaGuardada(fechaLimite), cerrada_en: null,
    procesoConcluidoAt: null, causaConclusion: null, createdAt: new Date("2026-10-01T12:00:00Z"), postulantes: 0, eliminable: false, retiro: null,
};

function renderizar(vacanteAEditar: VacanteItemConPostulaciones | null) {
    return render(<FormularioVacante vacanteAEditar={vacanteAEditar} onSuccess={mocks.onSuccess} onCancel={mocks.onCancel} opcionesHabilidades={[]} />);
}

async function guardar() {
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar cambios" }));
    await waitFor(() => expect(mocks.editar).toHaveBeenCalledOnce());
    return mocks.editar.mock.calls[0][1];
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.editar.mockResolvedValue({ success: true, message: "¡Vacante actualizada exitosamente!" });
});

describe("FormularioVacante", () => {
    it("RN-VAC-09 con postulantes bloquea las condiciones, explica qué hacer y deja editar lo demás", () => {
        renderizar({ ...vacante, postulantes: 2 });

        expect(screen.getByRole("note")).toHaveTextContent(avisoCondicionesFijas(2));
        for (const etiqueta of ["Tipo de contrato", "Modalidad", "Sueldo mín.", "Sueldo máx.", "Hora de entrada", "Hora de salida"]) {
            expect(screen.getByLabelText(etiqueta)).toBeDisabled();
        }
        // Estado y municipio (un combobox no toma su nombre del contenido)
        const ubicacion = screen.getAllByRole("combobox").filter((elemento) => elemento.tagName === "BUTTON");
        expect(ubicacion.map((boton) => boton.textContent?.trim())).toEqual(["Quintana Roo", "Othón P. Blanco"]);
        for (const boton of ubicacion) expect(boton).toBeDisabled();
        expect(screen.getAllByText(NOTA_CAMPO_BLOQUEADO).length).toBe(5);
        for (const etiqueta of ["Título de la oferta *", "Descripción del puesto *", "Cierre de vacante *"]) {
            expect(screen.getByLabelText(etiqueta)).toBeEnabled();
        }
    });

    it("RN-VAC-09 con postulantes envía las condiciones tal como están guardadas, también un horario antiguo", async () => {
        const horario = "Lunes a Viernes de 9:00 AM a 6:00 PM";
        renderizar({ ...vacante, postulantes: 1, horario });
        expect(screen.getByDisplayValue(horario)).toBeDisabled();
        fireEvent.change(screen.getByLabelText("Título de la oferta *"), { target: { value: "Desarrollador web" } });

        expect(await guardar()).toMatchObject({
            titulo: "Desarrollador web", tipo_contrato: "TIEMPO_COMPLETO", modalidad: "PRESENCIAL",
            estado: "Quintana Roo", municipio: "Othón P. Blanco", horario, sueldo_min: 10000, sueldo_max: 15000,
            fecha_limite: fechaLimite,
        });
    });

    it("RN-VAC-09 con postulantes no valida las condiciones bloqueadas: una vacante antigua sin ubicación se puede editar", async () => {
        // Como las del seed: sin estado ni municipio, con un horario libre y un sueldo mínimo mayor que el máximo
        const antigua = { ...vacante, postulantes: 1, estado: null, municipio: null, horario: "Rotativo de 6 horas diarias", sueldo_min: 9000, sueldo_max: 8000 };
        renderizar(antigua);
        fireEvent.change(screen.getByLabelText("Título de la oferta *"), { target: { value: "Recepcionista bilingüe" } });

        expect(await guardar()).toMatchObject({
            titulo: "Recepcionista bilingüe", estado: null, municipio: null, horario: "Rotativo de 6 horas diarias", sueldo_min: 9000, sueldo_max: 8000,
        });
        expect(screen.queryByText("Selecciona un estado")).not.toBeInTheDocument();
    });

    it("RN-VAC-09 sin postulantes (o solo canceladas) todo se edita y no hay aviso", async () => {
        renderizar(vacante);

        expect(screen.queryByRole("note")).not.toBeInTheDocument();
        expect(screen.queryByText(NOTA_CAMPO_BLOQUEADO)).not.toBeInTheDocument();
        for (const etiqueta of ["Tipo de contrato", "Modalidad", "Sueldo mín.", "Hora de entrada"]) {
            expect(screen.getByLabelText(etiqueta)).toBeEnabled();
        }
        fireEvent.change(screen.getByLabelText("Sueldo mín."), { target: { value: "12000" } });
        expect(await guardar()).toMatchObject({ sueldo_min: 12000, horario: "09:00 - 17:00" });
    });

    it("DEC-025 el formulario ya no pide plazas", () => {
        renderizar(null);
        expect(screen.queryByText(/Plazas \/ Cupos/)).not.toBeInTheDocument();
        expect(screen.queryByLabelText(/Plazas/)).not.toBeInTheDocument();
    });

    it.each([["al crear", null], ["al editar", vacante]] as const)("RN-VAC-11 %s el calendario va de mañana a 90 días y lo dice", (_caso, vacanteAEditar) => {
        renderizar(vacanteAEditar);
        const fecha = screen.getByLabelText("Cierre de vacante *");
        // Al editar el mínimo también es mañana: se puede acortar la fecha (HZ-88)
        expect(fecha).toHaveAttribute("min", getMinimaFechaCierreVacanteString());
        expect(fecha).toHaveAttribute("max", getMaximaFechaCierreVacanteString());
        expect(screen.getByText(textoRangoFechaCierre())).toBeInTheDocument();
    });

    it("RN-VAC-11 una fecha a más de 90 días no se envía y el formulario dice el rango", async () => {
        renderizar(vacante);
        fireEvent.change(screen.getByLabelText("Cierre de vacante *"), { target: { value: sumarDias(hoyEnChetumal(), 91) } });
        fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

        expect(await screen.findByText("La fecha de cierre debe estar entre mañana y 90 días")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Confirmar cambios" })).not.toBeInTheDocument();
        expect(mocks.editar).not.toHaveBeenCalled();
    });
});
