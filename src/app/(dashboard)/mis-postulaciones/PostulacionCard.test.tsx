// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ modal: vi.fn<(props: Record<string, unknown>) => null>() }));

vi.mock("@/actions/postulaciones", () => ({
    cancelarPostulacionAction: vi.fn(), reactivarPostulacionAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/components/ModalPostulacion", () => ({ default: mocks.modal }));
vi.mock("@/components/ModalDetalleSnapshot", () => ({ default: () => null }));
vi.mock("@/components/ModalDetalleVacante", () => ({ default: () => null }));

import PostulacionCard from "./PostulacionCard";
import type { TarjetaPostulacion } from "@/lib/postulaciones/misPostulaciones";

function postulacion(tipo_contrato: string, extra: Partial<TarjetaPostulacion> = {}): TarjetaPostulacion {
    const ahora = Date.now();
    return {
        id: 5, vacanteId: 3, estatus: "ENVIADA", canceladaConLaCuenta: false,
        createdAt: new Date(ahora - 60_000), editableHasta: new Date(ahora + 4 * 60_000),
        vacante: {
            id: 3, empresaId: 4, titulo: "Estadía en soporte", estatus: "ABIERTA", descripcion: "", tipo_contrato,
            modalidad: "PRESENCIAL", horario: null, estado: null, municipio: null, sueldo_min: null, sueldo_max: null,
            habilidades_req: [], idiomas_req: [], createdAt: new Date(ahora - 86_400_000),
            empresa: { id: 4, nombre_comercial: "Empresa Uno", logo_url: null, disponible: true },
        },
        tieneInvitacionChat: false, mensaje: null, avisoEmpresa: null, envio: { bio: null, habilidades: [], idiomas: [], urlCV: null },
        ...extra,
    } as TarjetaPostulacion;
}

describe("PostulacionCard: editar dentro de la gracia (RN-POS-16, HZ-85)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.modal.mockReturnValue(null);
    });

    it.each(["ESTADIA", "TIEMPO_COMPLETO"])("RN-POS-16 al editar, el modal recibe el tipo de contrato de la vacante (%s)", (tipo) => {
        render(<PostulacionCard postulacion={postulacion(tipo)} />);
        fireEvent.click(screen.getByRole("button", { name: "Editar Postulación" }));
        expect(mocks.modal.mock.calls.at(-1)?.[0]).toMatchObject({ isEdit: true, tipoContrato: tipo, vacanteId: 3 });
    });
});

describe("PostulacionCard: Seleccionada es el final (RN-POS-08, RN-POS-09)", () => {
    it("RN-POS-08 una postulación seleccionada no muestra reserva, ni Confirmar Plaza ni Declinar", () => {
        const seleccionada = postulacion("TIEMPO_COMPLETO", { estatus: "ACEPTADA", editableHasta: new Date(Date.now() - 60_000) });
        render(<PostulacionCard postulacion={seleccionada} />);
        expect(screen.getByText("Seleccionada")).toBeInTheDocument();
        for (const texto of [/oferta de plaza/i, /Confirmar Plaza/, /Declinar/, /Plaza Confirmada/, /Reserva Vencida/]) {
            expect(screen.queryByText(texto)).not.toBeInTheDocument();
        }
    });
});

describe("PostulacionCard: lo cancelado con la cuenta no se reactiva (RN-POS-03)", () => {
    it("RN-POS-03 decide con el booleano del servidor, sin recibir la causa del cierre", () => {
        const cancelada = (canceladaConLaCuenta: boolean) => postulacion("TIEMPO_COMPLETO", { estatus: "CANCELADA", canceladaConLaCuenta });
        const { rerender } = render(<PostulacionCard postulacion={cancelada(false)} />);
        expect(screen.getByRole("button", { name: /Reactivar/ })).toBeInTheDocument();
        rerender(<PostulacionCard postulacion={cancelada(true)} />);
        expect(screen.queryByRole("button", { name: /Reactivar/ })).not.toBeInTheDocument();
    });
});

describe("PostulacionCard: aviso neutro cuando la empresa no puede avanzar (RN-EMP-17)", () => {
    it("RN-EMP-17 muestra el aviso que manda el servidor y nada si no hay", () => {
        const aviso = "La empresa no está disponible por ahora. Si no se resuelve en 30 días, tu postulación se cerrará y te avisaremos.";
        const { rerender } = render(<PostulacionCard postulacion={postulacion("TIEMPO_COMPLETO", { avisoEmpresa: aviso })} />);
        expect(screen.getByRole("status")).toHaveTextContent(aviso);
        rerender(<PostulacionCard postulacion={postulacion("TIEMPO_COMPLETO", { avisoEmpresa: null })} />);
        expect(screen.queryByText(aviso)).not.toBeInTheDocument();
    });
});

describe("PostulacionCard: quién escribió el mensaje (HZ-67)", () => {
    const decidida = (mensaje: TarjetaPostulacion["mensaje"]) =>
        postulacion("TIEMPO_COMPLETO", { estatus: "RECHAZADA", editableHasta: new Date(Date.now() - 60_000), mensaje });

    it("HZ-67 lo que escribió la empresa va como «Mensaje de la empresa»", () => {
        render(<PostulacionCard postulacion={decidida({ texto: "Buscamos inglés avanzado", etiqueta: "Mensaje de la empresa", deJoby: false })} />);
        expect(screen.getByText("Mensaje de la empresa")).toBeInTheDocument();
        expect(screen.getByText("Buscamos inglés avanzado")).toBeInTheDocument();
        expect(screen.queryByText("Aviso de Joby")).not.toBeInTheDocument();
    });

    it("HZ-67 un texto automático va como «Aviso de Joby», no como mensaje de la empresa", () => {
        render(<PostulacionCard postulacion={decidida({ texto: "La convocatoria terminó sin una respuesta de la empresa. Te invitamos a seguir postulando", etiqueta: "Aviso de Joby", deJoby: true })} />);
        expect(screen.getByText("Aviso de Joby")).toBeInTheDocument();
        expect(screen.queryByText("Mensaje de la empresa")).not.toBeInTheDocument();
    });

    it("HZ-67 sin mensaje de la empresa ni de Joby no hay recuadro", () => {
        render(<PostulacionCard postulacion={decidida(null)} />);
        expect(screen.queryByText("Mensaje de la empresa")).not.toBeInTheDocument();
        expect(screen.queryByText("Aviso de Joby")).not.toBeInTheDocument();
    });
});
