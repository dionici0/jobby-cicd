// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";

const mocks = vi.hoisted(() => ({
    aprobar: vi.fn(), rechazar: vi.fn(), corregir: vi.fn(), reactivar: vi.fn(), revisar: vi.fn(), cambios: vi.fn(),
    refresh: vi.fn(), exito: vi.fn(), error: vi.fn(),
}));

vi.mock("@/actions/adminEmpresas", () => ({
    aprobarEmpresa: mocks.aprobar, rechazarEmpresa: mocks.rechazar, solicitarCorreccion: mocks.corregir,
    reactivarEmpresa: mocks.reactivar, revisarConstanciaFiscal: mocks.revisar, enviarCambioDesdeAprobada: mocks.cambios,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.exito, error: mocks.error, loading: vi.fn(), dismiss: vi.fn() } }));

import RevisionWizardClient from "./RevisionWizardClient";

type Props = ComponentProps<typeof RevisionWizardClient>;
const nada = { pedirCorreccion: false, rechazar: false, aprobar: false, pedirCambiosAprobada: false, suspender: false, reactivarHacia: null };

function props(cambios: Partial<Props> & { estatus?: string } = {}): Props {
    const { estatus = "PENDIENTE", ...resto } = cambios;
    return {
        empresa: {
            id: 19, nombre_comercial: "Empresa Uno", descripcion: "Servicios", estatus_verificacion: estatus, rfc: "EUN010101AAA",
            razon_social: "Empresa Uno SA", nombre: "Ana", apellidoPaterno: "Pérez", cargo_contacto: "RH", contactoAutorizado: true,
            fotos_empresa: [], usuario: { correo: "rh@empresa.test" }, comunicaciones: [],
        } as unknown as Props["empresa"],
        enlaces: {},
        constanciaFiscal: { disponible: true, resultado: "PENDIENTE", subidaAt: null, revisadaAt: null },
        acciones: { ...nada, pedirCorreccion: true, rechazar: true, aprobar: true },
        faltantesAprobar: [],
        ...resto,
    };
}

beforeEach(() => vi.resetAllMocks());

describe("RevisionWizardClient (RN-ADM-03, RN-EMP-03, RN-EMP-10, RN-EMP-18)", () => {
    it("RN-ADM-03 solo muestra los botones que el servidor acepta", () => {
        const { rerender } = render(<RevisionWizardClient {...props()} />);
        for (const nombre of [/Prevenir \/ Regresar/, /Rechazar/, /Aprobar/]) expect(screen.getByRole("button", { name: nombre })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Suspender/ })).not.toBeInTheDocument();

        rerender(<RevisionWizardClient {...props({ estatus: "REQUIERE_CAMBIOS", acciones: { ...nada, suspender: true } })} />);
        expect(screen.queryByRole("button", { name: /Rechazar/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Prevenir/ })).not.toBeInTheDocument();
        expect(screen.getByText(/Está corrigiendo su solicitud/)).toHaveTextContent("Para sacarla de Joby, usa «Sanciones».");

        rerender(<RevisionWizardClient {...props({ estatus: "SIN_ENVIAR", acciones: nada })} />);
        expect(screen.getByText(/Todavía no envía su solicitud/)).toBeInTheDocument();
    });

    it("«Dictaminar» ya no suspende ni levanta la suspensión: eso está en «Sanciones» (PM, 2026-11-29)", () => {
        const { rerender } = render(<RevisionWizardClient {...props({ estatus: "APROBADA", acciones: { ...nada, pedirCambiosAprobada: true, suspender: true } })} />);
        expect(screen.getByRole("button", { name: /Solicitar nuevos cambios/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Suspender/ })).not.toBeInTheDocument();

        rerender(<RevisionWizardClient {...props({ estatus: "SUSPENDIDA", acciones: { ...nada, reactivarHacia: "APROBADA" } })} />);
        expect(screen.queryByRole("button", { name: /Reabrir|Levantar|Activar/ })).not.toBeInTheDocument();
        expect(screen.getByText(/Está suspendida: para levantar la suspensión o desactivar su cuenta, usa «Sanciones»/)).toBeInTheDocument();
    });

    it("HZ-36 (KAN-47) el historial de mensajes muestra el nombre que tenía el admin en la fecha", () => {
        const base = props();
        const comunicaciones = [
            { id: 1, asunto: "Faltan datos", mensaje: "Sube tu logo", tipo: "CORRECCION_DATOS", createdAt: new Date("2026-11-20T15:00:00Z"), adminNombre: "Rosa Díaz" },
            { id: 2, asunto: "Antiguo", mensaje: "Sin nombre guardado", tipo: "RECHAZO", createdAt: new Date("2026-11-19T15:00:00Z"), adminNombre: null },
        ];
        render(<RevisionWizardClient {...base} empresa={{ ...base.empresa, comunicaciones } as Props["empresa"]} />);
        expect(screen.getByText("Rosa Díaz")).toBeInTheDocument();
        expect(screen.getByText("Un admin")).toBeInTheDocument();
    });

    it("RN-EMP-19 DEC-084 en revisión, si ya fue aprobada, no hay «Rechazar» y la ficha dice por qué", () => {
        render(<RevisionWizardClient {...props({ acciones: { ...nada, pedirCorreccion: true, aprobar: true } })} />);
        expect(screen.queryByRole("button", { name: /Rechazar/ })).not.toBeInTheDocument();
        expect(screen.getByRole("note")).toHaveTextContent(/ya fue aprobada antes, así que no se rechaza/);
    });

    it("RN-EMP-13 en revisión sin constancia que revisar, la ficha indica usar «Prevenir / Regresar»", () => {
        render(<RevisionWizardClient {...props({ constanciaFiscal: { disponible: false, resultado: "CORRECCION_REQUERIDA", subidaAt: null, revisadaAt: null } })} />);
        fireEvent.click(screen.getByRole("button", { name: /Docs Legales/ }));
        expect(screen.getByText(/la empresa no puede subirla mientras está en revisión. Usa «Prevenir \/ Regresar» para pedírsela/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Registrar discrepancia" })).not.toBeInTheDocument();
    });

    it("RN-EMP-03 con algo pendiente, «Aprobar» está deshabilitado y dice qué falta", () => {
        render(<RevisionWizardClient {...props({ faltantesAprobar: ["Logo de la empresa", "Constancia fiscal validada"] })} />);
        expect(screen.getByRole("button", { name: /Aprobar/ })).toBeDisabled();
        expect(screen.getByText("Logo de la empresa")).toBeInTheDocument();
        expect(screen.getByText("Constancia fiscal validada")).toBeInTheDocument();
    });

    it("RN-EMP-18 «Registrar discrepancia» pide qué no coincide y lo manda al servidor", async () => {
        mocks.revisar.mockResolvedValue({ success: true });
        render(<RevisionWizardClient {...props()} />);
        fireEvent.click(screen.getByRole("button", { name: /Docs Legales/ }));
        fireEvent.click(screen.getByRole("button", { name: "Registrar discrepancia" }));
        const confirmar = screen.getByRole("button", { name: /Registrar y regresar a correcciones/ });
        expect(confirmar).toBeDisabled();
        fireEvent.change(screen.getByLabelText("Qué no coincide"), { target: { value: "El RFC no coincide" } });
        fireEvent.click(confirmar);
        await waitFor(() => expect(mocks.revisar).toHaveBeenCalledWith(19, false, "El RFC no coincide"));
        expect(mocks.refresh).toHaveBeenCalled();
    });

    it("RN-EMP-04 el rechazo ya no dice «veredicto final»: explica que se puede reabrir (DEC-023)", () => {
        render(<RevisionWizardClient {...props()} />);
        fireEvent.click(screen.getByRole("button", { name: /Rechazar/ }));
        expect(screen.queryByText(/veredicto final/)).not.toBeInTheDocument();
        expect(screen.getByText(/la escuela puede reabrirla con «Reabrir solicitud»/)).toBeInTheDocument();
    });

    it("RN-EMP-10 una rechazada se reabre con «Reabrir solicitud» y pasa a «Requiere cambios» (DEC-022)", async () => {
        mocks.reactivar.mockResolvedValue({ success: true });
        render(<RevisionWizardClient {...props({ estatus: "RECHAZADA", acciones: { ...nada, reactivarHacia: "REQUIERE_CAMBIOS" } })} />);

        fireEvent.click(screen.getByRole("button", { name: "Reabrir solicitud" }));
        expect(screen.getByText("Reabrir la solicitud")).toBeInTheDocument();
        expect(screen.getByText(/deberá subir una constancia fiscal nueva/)).toBeInTheDocument();
        fireEvent.change(screen.getByPlaceholderText("Motivo para reabrir la solicitud..."), { target: { value: "Ya aclaró su RFC" } });
        fireEvent.click(screen.getByRole("button", { name: "Sí, reabrir" }));

        await waitFor(() => expect(mocks.reactivar).toHaveBeenCalledWith(19, "Ya aclaró su RFC"));
        expect(mocks.exito).toHaveBeenCalledWith("Listo: la empresa pasó a «Requiere cambios».");
    });

    it("DEC-091 con la cuenta desactivada no se reabre la solicitud: primero se reactiva la cuenta", () => {
        render(<RevisionWizardClient {...props({ estatus: "RECHAZADA", acciones: { ...nada, reactivarHacia: "REQUIERE_CAMBIOS" } })} cuentaDesactivada />);

        expect(screen.queryByRole("button", { name: "Reabrir solicitud" })).not.toBeInTheDocument();
        expect(screen.getByText(/La cuenta está desactivada: para seguir con su solicitud, primero reactívala en «Sanciones»/)).toBeInTheDocument();
    });

    it("DEC-092 la última constancia validada se ve con sus fechas y se descarga, sin aviso de renovación (PM, 2026-11-30)", () => {
        const validada = { subidaAt: "2026-08-01T15:00:00.000Z", revisadaAt: "2026-08-03T15:00:00.000Z" };
        render(<RevisionWizardClient {...props({
            estatus: "APROBADA", acciones: { ...nada, pedirCambiosAprobada: true },
            constanciaFiscal: { disponible: false, resultado: "VALIDADA", subidaAt: null, revisadaAt: null, validada },
        })} />);
        fireEvent.click(screen.getByRole("button", { name: /Docs Legales/ }));

        expect(screen.getByText("Última constancia validada")).toBeInTheDocument();
        expect(screen.getByText(/Subida el/)).toHaveTextContent("Subida el 1/8/2026 · validada el 3/8/2026");
        expect(screen.getByRole("link", { name: /Descargar la validada/ })).toHaveAttribute("href", "/api/admin/empresas/19/constancia-fiscal?version=validada");
        // La regla de emisión («emitido hace no más de 3 meses») se queda; el aviso de renovación, no
        expect(screen.queryByText(/Tiene más de 3 meses|Subida hace/)).not.toBeInTheDocument();
    });

    it("RN-EMP-04 «Pedir nuevos cambios» manda si se pide otra CSF y se cierra al confirmar (HZ-55)", async () => {
        mocks.cambios.mockResolvedValue({ success: true });
        render(<RevisionWizardClient {...props({ estatus: "APROBADA", acciones: { ...nada, pedirCambiosAprobada: true, suspender: true } })} />);
        fireEvent.click(screen.getByRole("button", { name: /Solicitar nuevos cambios/ }));
        expect(screen.getByText(/Su constancia fiscal sigue validada, salvo que marques la casilla/)).toBeInTheDocument();
        fireEvent.change(screen.getByPlaceholderText("Motivo de los nuevos cambios..."), { target: { value: "Actualiza tu logo" } });
        fireEvent.click(screen.getByRole("checkbox", { name: "Pedir también una constancia fiscal nueva" }));
        fireEvent.click(screen.getByRole("button", { name: "Confirmar solicitud" }));
        await waitFor(() => expect(mocks.cambios).toHaveBeenCalledWith(19, "Actualiza tu logo", true));
        await waitFor(() => expect(screen.queryByText("Pedir nuevos cambios")).not.toBeInTheDocument());
    });
});
