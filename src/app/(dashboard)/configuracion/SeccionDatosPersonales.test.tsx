// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({ guardar: vi.fn() }));
vi.mock("@/actions/perfil", () => ({
  actualizarConfiguracionEstudiante: mocks.guardar,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

import SeccionDatosPersonales from "./SeccionDatosPersonales";

const estudiante = {
  nombre: "Diego",
  apellidoPaterno: "Beltran",
  apellidoMaterno: "Can",
  matricula: "1234567890",
  carreraId: 1,
  nombre_modificado_at: null,
  cambio_carrera_usado: false,
  periodo_academico: 5,
  estatus_academico: "ACTIVO" as const,
};
const carreras = [
  { id: 1, nombre: "TI" },
  { id: 2, nombre: "Mecatrónica" },
];

describe("SeccionDatosPersonales", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.guardar.mockResolvedValue({ success: true });
  });

  it("RN-CTA-20 la matrícula se ve bloqueada y no se manda al guardar", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={estudiante} carreras={carreras} />);

    expect(screen.getByDisplayValue("1234567890")).toHaveAttribute("readonly");
    expect(screen.getByText("Dato institucional bloqueado por seguridad.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));
    expect(mocks.guardar).toHaveBeenCalledOnce();
    expect(mocks.guardar.mock.calls[0][0]).not.toHaveProperty("matricula");
  });

  it("RN-CTA-21 un estudiante activo cambia de cuatrimestre", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={estudiante} carreras={carreras} />);

    await user.selectOptions(screen.getByLabelText("Cuatrimestre que cursas *"), "6");
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));
    expect(mocks.guardar).toHaveBeenCalledWith(expect.objectContaining({ estatus_academico: "ACTIVO", periodo_academico: 6 }));
  });

  it("RN-CTA-21 al elegir Egresado deja de pedir el cuatrimestre", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={estudiante} carreras={carreras} />);

    await user.selectOptions(screen.getByLabelText("Estatus académico *"), "EGRESADO");
    expect(screen.queryByLabelText("Cuatrimestre que cursas *")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));
    expect(mocks.guardar).toHaveBeenCalledWith(expect.objectContaining({ estatus_academico: "EGRESADO", periodo_academico: null }));
  });

  it("RN-CTA-21 un egresado puede volver a Activo, eligiendo su cuatrimestre", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={{ ...estudiante, estatus_academico: "EGRESADO", periodo_academico: null }} carreras={carreras} />);

    await user.selectOptions(screen.getByLabelText("Estatus académico *"), "ACTIVO");
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));
    expect(screen.getByText("Selecciona en qué cuatrimestre estás")).toBeInTheDocument();
    expect(mocks.guardar).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Cuatrimestre que cursas *"), "7");
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));
    expect(mocks.guardar).toHaveBeenCalledWith(expect.objectContaining({ estatus_academico: "ACTIVO", periodo_academico: 7 }));
  });

  it("muestra error de validación cuando se vacía el nombre", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={estudiante} carreras={carreras} />);

    await user.clear(screen.getByLabelText("Nombre(s) *"));
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));

    expect(screen.getByText("El nombre es requerido")).toBeInTheDocument();
  });

  it("abre el modal de advertencia al cambiar de carrera", async () => {
    const user = userEvent.setup();
    render(<SeccionDatosPersonales isOpen onToggle={() => {}} estudiante={estudiante} carreras={carreras} />);

    await user.selectOptions(screen.getByLabelText("Carrera *"), "2");
    await user.click(screen.getByRole("button", { name: /Guardar cambios/ }));

    expect(screen.getByText("Advertencia de Cambio")).toBeInTheDocument();
  });

  it("llama onToggle al hacer clic en el encabezado", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    render(<SeccionDatosPersonales isOpen={false} onToggle={onToggle} estudiante={estudiante} carreras={carreras} />);

    await user.click(screen.getByRole("button", { name: /Datos Personales y Academia/ }));

    expect(onToggle).toHaveBeenCalled();
  });
});
