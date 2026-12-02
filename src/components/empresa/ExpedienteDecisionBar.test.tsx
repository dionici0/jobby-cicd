// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { StrictMode, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusPostulacion } from "@prisma/client";

type ResultadoVista = { success: true; estatusActual: EstatusPostulacion; versionActual: number }
    | { success: false; error: string };
type PropsDecision = ComponentProps<typeof import("./ModalCambiarEstatusCandidato").default>;
type PropsInvitacion = ComponentProps<typeof import("@/components/chat/ModalInvitarConversar").ModalInvitarConversar>;

const mocks = vi.hoisted(() => ({
    marcarVista: vi.fn<(id: number, version: number) => Promise<ResultadoVista>>(),
    refresh: vi.fn(),
}));

vi.mock("@/actions/postulaciones", () => ({ marcarPostulacionVistaAction: mocks.marcarVista }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("./ModalCambiarEstatusCandidato", () => ({
    default: ({ postulacionId, estatusActual, versionActual, onClose }: PropsDecision) => (
        <div role="dialog" aria-label="Decidir candidato" data-id={postulacionId} data-estatus={estatusActual} data-version={versionActual}>
            <button onClick={onClose}>Cerrar decision</button>
        </div>
    ),
}));
vi.mock("@/components/chat/ModalInvitarConversar", () => ({
    ModalInvitarConversar: ({ isOpen, postulacionId }: PropsInvitacion) => isOpen
        ? <div role="dialog" aria-label="Invitar candidato" data-id={postulacionId} />
        : null,
}));

import ExpedienteDecisionBar from "./ExpedienteDecisionBar";

const props = {
    postulacionId: 10,
    nombreCandidato: "Ana Perez",
    estatusActual: EstatusPostulacion.ENVIADA,
    versionActual: 7,
    // La barra trae «Invitar a Conversar» apagado por defecto (RN-GEN-01); estas pruebas lo prueban encendido
    puedeInvitarAConversar: true,
};

function vistaPendiente() {
    let resolver!: (resultado: ResultadoVista) => void;
    let rechazar!: (error: Error) => void;
    const promesa = new Promise<ResultadoVista>((resolve, reject) => { resolver = resolve; rechazar = reject; });
    return { promesa, resolver, rechazar };
}

function controles() {
    return {
        decision: screen.getByRole("button", { name: /Calificar/ }),
        invitacion: screen.getByRole("button", { name: /Invitar a Conversar/ }),
    };
}

beforeEach(() => {
    vi.resetAllMocks();
    mocks.marcarVista.mockResolvedValue({ success: true, estatusActual: EstatusPostulacion.VISTA, versionActual: 8 });
});

describe("ExpedienteDecisionBar según el estado de la empresa (RN-POS-06)", () => {
    it("RN-POS-06 en correcciones no ofrece invitar a conversar (el chat sigue como estaba, P-GEN-05)", () => {
        render(<ExpedienteDecisionBar {...props} puedeSeleccionar={false} puedeInvitarAConversar={false} />);
        expect(screen.getByRole("button", { name: /Calificar/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Invitar a Conversar/ })).not.toBeInTheDocument();
    });
});

describe("ExpedienteDecisionBar primera apertura", () => {
    it("conserva los otros callers sin registrar lecturas y deriva sus datos de props actuales", () => {
        const { rerender } = render(<ExpedienteDecisionBar {...props} />);
        expect(mocks.marcarVista).not.toHaveBeenCalled();
        expect(controles().decision).toBeEnabled();
        expect(controles().invitacion).toBeEnabled();
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "7");

        rerender(<ExpedienteDecisionBar {...props} estatusActual={EstatusPostulacion.EN_REVISION} versionActual={11} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "11");
        expect(screen.getByRole("dialog")).toHaveAttribute("data-estatus", "EN_REVISION");
        expect(mocks.marcarVista).not.toHaveBeenCalled();
    });

    it("no escribe al renderizar en el servidor o preparar un prefetch", () => {
        const html = renderToString(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        expect(mocks.marcarVista).not.toHaveBeenCalled();
        expect(html).toContain("Registrando apertura");
        expect(html.match(/disabled=""/g)).toHaveLength(2);
    });

    it("registra solo al montar, bloquea ambos controles y usa el estatus/version devueltos", async () => {
        const pendiente = vistaPendiente();
        mocks.marcarVista.mockReturnValue(pendiente.promesa);
        render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);

        expect(mocks.marcarVista).toHaveBeenCalledExactlyOnceWith(10, 7);
        expect(controles().decision).toBeDisabled();
        expect(controles().invitacion).toBeDisabled();
        fireEvent.click(controles().decision);
        fireEvent.click(controles().invitacion);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        await act(async () => pendiente.resolver({ success: true, estatusActual: EstatusPostulacion.VISTA, versionActual: 8 }));
        expect(controles().decision).toBeEnabled();
        expect(controles().invitacion).toBeEnabled();
        expect(screen.getByText("Vista")).toBeInTheDocument();
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "8");
        expect(screen.getByRole("dialog")).toHaveAttribute("data-estatus", "VISTA");
    });

    it("reutiliza la solicitud con StrictMode y re-renders de la misma version", async () => {
        const pendiente = vistaPendiente();
        mocks.marcarVista.mockReturnValue(pendiente.promesa);
        const { rerender } = render(<StrictMode><ExpedienteDecisionBar {...props} registrarPrimeraVista /></StrictMode>);
        rerender(<StrictMode><ExpedienteDecisionBar {...props} registrarPrimeraVista /></StrictMode>);
        expect(mocks.marcarVista).toHaveBeenCalledExactlyOnceWith(10, 7);

        await act(async () => pendiente.resolver({ success: true, estatusActual: EstatusPostulacion.VISTA, versionActual: 8 }));
        expect(controles().decision).toBeEnabled();
        expect(mocks.marcarVista).toHaveBeenCalledTimes(1);
    });

    it("ofrece reintento tras un error y vuelve a bloquear hasta confirmar la apertura", async () => {
        const reintento = vistaPendiente();
        mocks.marcarVista
            .mockResolvedValueOnce({ success: false, error: "La version cambio. Intenta otra vez." })
            .mockReturnValueOnce(reintento.promesa);
        render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);

        expect(await screen.findByRole("alert")).toHaveTextContent("La version cambio");
        expect(controles().decision).toBeDisabled();
        expect(controles().invitacion).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Reintentar apertura" }));
        expect(mocks.marcarVista).toHaveBeenNthCalledWith(2, 10, 7);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(controles().decision).toBeDisabled();

        await act(async () => reintento.resolver({ success: true, estatusActual: EstatusPostulacion.EN_REVISION, versionActual: 9 }));
        expect(controles().invitacion).toBeEnabled();
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "9");
    });

    it("maneja rechazos de transporte sin dejar el expediente bloqueado sin reintento", async () => {
        const pendiente = vistaPendiente();
        mocks.marcarVista.mockReturnValueOnce(pendiente.promesa);
        render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        await act(async () => pendiente.rechazar(new Error("network")));
        expect(screen.getByRole("alert")).toHaveTextContent("No se pudo registrar la apertura");
        fireEvent.click(screen.getByRole("button", { name: "Reintentar apertura" }));
        await waitFor(() => expect(controles().decision).toBeEnabled());
    });

    it("descarta la respuesta temporal cuando llegan props de una version mas reciente", async () => {
        const siguiente = vistaPendiente();
        mocks.marcarVista.mockReturnValueOnce(Promise.resolve({ success: true, estatusActual: EstatusPostulacion.VISTA, versionActual: 8 }));
        const { rerender } = render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        await waitFor(() => expect(controles().decision).toBeEnabled());
        fireEvent.click(controles().decision);

        mocks.marcarVista.mockReturnValueOnce(siguiente.promesa);
        rerender(<ExpedienteDecisionBar {...props} estatusActual={EstatusPostulacion.EN_REVISION} versionActual={12} registrarPrimeraVista />);
        // HZ-54: la etiqueta, no el nombre interno
        expect(screen.getByText("En Revisión")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(controles().decision).toBeDisabled();
        expect(mocks.marcarVista).toHaveBeenNthCalledWith(2, 10, 12);

        await act(async () => siguiente.resolver({ success: true, estatusActual: EstatusPostulacion.EN_REVISION, versionActual: 12 }));
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "12");
    });

    it.each(["success", "error"])("ignora un resultado %s tardio de otro expediente", async (tipo) => {
        const anterior = vistaPendiente();
        const actual = vistaPendiente();
        mocks.marcarVista.mockReturnValueOnce(anterior.promesa).mockReturnValueOnce(actual.promesa);
        const { rerender } = render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        rerender(<ExpedienteDecisionBar {...props} postulacionId={20} versionActual={3} registrarPrimeraVista />);
        expect(mocks.marcarVista).toHaveBeenNthCalledWith(2, 20, 3);

        await act(async () => anterior.resolver(tipo === "success"
            ? { success: true, estatusActual: EstatusPostulacion.ACEPTADA, versionActual: 99 }
            : { success: false, error: "Error obsoleto" }));
        expect(controles().decision).toBeDisabled();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();

        await act(async () => actual.resolver({ success: true, estatusActual: EstatusPostulacion.VISTA, versionActual: 4 }));
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-id", "20");
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "4");
    });

    it("permite reintentar el expediente actual aunque una solicitud anterior siga pendiente", async () => {
        const anterior = vistaPendiente();
        mocks.marcarVista.mockReturnValueOnce(anterior.promesa).mockResolvedValueOnce({ success: false, error: "Reintenta" });
        const { rerender } = render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        rerender(<ExpedienteDecisionBar {...props} postulacionId={20} versionActual={3} registrarPrimeraVista />);

        expect(await screen.findByRole("alert")).toHaveTextContent("Reintenta");
        const boton = screen.getByRole("button", { name: "Reintentar apertura" });
        expect(boton).toBeEnabled();
        fireEvent.click(boton);
        await waitFor(() => expect(controles().decision).toBeEnabled());
        expect(mocks.marcarVista).toHaveBeenNthCalledWith(3, 20, 3);

        await act(async () => anterior.resolver({ success: false, error: "Error tardio" }));
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(controles().decision).toBeEnabled();
    });

    it.each([EstatusPostulacion.ACEPTADA, EstatusPostulacion.RECHAZADA, EstatusPostulacion.CANCELADA])("no ofrece decision para estatus terminal %s", (estatus) => {
        render(<ExpedienteDecisionBar {...props} estatusActual={estatus} />);
        expect(screen.queryByRole("button", { name: /Calificar/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Invitar a Conversar" })).toBeEnabled();
        expect(mocks.marcarVista).not.toHaveBeenCalled();
    });

    it("registra apertura de seleccion concluida sin permitir decidir y conserva chat", async () => {
        render(<ExpedienteDecisionBar {...props} puedeDecidir={false} registrarPrimeraVista />);
        expect(screen.queryByRole("button", { name: /Calificar/ })).not.toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("button", { name: "Invitar a Conversar" })).toBeEnabled());
        expect(mocks.marcarVista).toHaveBeenCalledExactlyOnceWith(10, 7);
        fireEvent.click(screen.getByRole("button", { name: "Invitar a Conversar" }));
        expect(screen.getByRole("dialog", { name: "Invitar candidato" })).toBeInTheDocument();
    });

    it("retira la decision pendiente con nuevo permiso sin efectos de escritura", () => {
        const { rerender } = render(<ExpedienteDecisionBar {...props} />);
        fireEvent.click(controles().decision);
        expect(screen.getByRole("dialog", { name: "Decidir candidato" })).toBeInTheDocument();
        rerender(<ExpedienteDecisionBar {...props} puedeDecidir={false} />);
        expect(screen.queryByRole("dialog", { name: "Decidir candidato" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Calificar/ })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Invitar a Conversar" })).toBeEnabled();
        expect(mocks.marcarVista).not.toHaveBeenCalled();
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("respeta una resolucion final devuelta por la accion sin ofrecer otra decision", async () => {
        mocks.marcarVista.mockResolvedValue({ success: true, estatusActual: EstatusPostulacion.ACEPTADA, versionActual: 14 });
        render(<ExpedienteDecisionBar {...props} registrarPrimeraVista />);
        await waitFor(() => expect(screen.getByRole("button", { name: /Invitar a Conversar/ })).toBeEnabled());
        expect(screen.queryByRole("button", { name: /Calificar/ })).not.toBeInTheDocument();
        expect(screen.getByText("Seleccionada")).toBeInTheDocument();
    });
});
