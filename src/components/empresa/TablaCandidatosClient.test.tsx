// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { ComponentProps } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EstatusPostulacion } from "@prisma/client";

type PropsDecision = ComponentProps<typeof import("./ModalCambiarEstatusCandidato").default>;
const mocks = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/lib/utils/hash", () => ({ encodeId: (id: number) => `hash-${id}` }));
vi.mock("./ModalCambiarEstatusCandidato", () => ({
    default: ({ postulacionId, estatusActual, versionActual, puedeSeleccionar }: PropsDecision) => (
        <div role="dialog" data-id={postulacionId} data-estatus={estatusActual} data-version={versionActual}
            data-seleccionar={String(puedeSeleccionar)} />
    ),
}));

import TablaCandidatosClient from "./TablaCandidatosClient";

type PropsTabla = ComponentProps<typeof TablaCandidatosClient>;
const candidato: PropsTabla["candidatos"][number] = {
    id: 10, estatus: EstatusPostulacion.ENVIADA, version: 7,
    createdAt: new Date("2026-10-01T12:00:00Z"), primeraVistaAt: null,
    resumen: { nombre: null, bio: "Bio historica", habilidades: ["React"] }, disponible: true,
    dadoDeBaja: false, canceladaPorBaja: false,
    estudiante: { id: 3, nombre: "Ana", apellidoPaterno: "Perez", matricula: "123" },
};
/** Como llega desde la página cuando la cuenta del estudiante ya no se muestra. */
const oculto: PropsTabla["candidatos"][number] = {
    ...candidato, id: 11, estatus: EstatusPostulacion.ACEPTADA, disponible: false,
    resumen: null, estudiante: null,
};
const props: PropsTabla = { candidatos: [candidato] };

beforeEach(() => vi.resetAllMocks());

describe("TablaCandidatosClient", () => {
    it.each([EstatusPostulacion.ENVIADA, EstatusPostulacion.VISTA, EstatusPostulacion.EN_REVISION])("permite decidir una candidatura pendiente %s", (estatus) => {
        render(<TablaCandidatosClient {...props} candidatos={[{ ...candidato, estatus }]} />);
        fireEvent.click(screen.getByRole("button", { name: "Decidir" }));
        expect(screen.getByRole("dialog")).toHaveAttribute("data-estatus", estatus);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "7");
        expect(screen.getByRole("link", { name: "Ver" })).toHaveAttribute("href", "/perfil-estudiante-snapshot/hash-10");
    });

    it.each([EstatusPostulacion.ACEPTADA, EstatusPostulacion.RECHAZADA, EstatusPostulacion.CANCELADA])("mantiene lectura sin decision para %s", (estatus) => {
        render(<TablaCandidatosClient {...props} candidatos={[{ ...candidato, estatus }]} />);
        expect(screen.queryByRole("button", { name: "Decidir" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Ver" })).toBeInTheDocument();
    });

    it("retira una decision abierta cuando la seleccion concluye", () => {
        const { rerender } = render(<TablaCandidatosClient {...props} />);
        fireEvent.click(screen.getByRole("button", { name: "Decidir" }));
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        rerender(<TablaCandidatosClient {...props} puedeDecidir={false} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Decidir" })).not.toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Ver" })).toBeInTheDocument();
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("RN-POS-06 pasa al modal si la empresa puede seleccionar (en correcciones, no)", () => {
        const { rerender } = render(<TablaCandidatosClient {...props} />);
        fireEvent.click(screen.getByRole("button", { name: "Decidir" }));
        expect(screen.getByRole("dialog")).toHaveAttribute("data-seleccionar", "true");
        rerender(<TablaCandidatosClient {...props} puedeSeleccionar={false} />);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-seleccionar", "false");
    });

    it("usa metadata fresca del seleccionado y retira el dialogo al resolverse", () => {
        const { rerender } = render(<TablaCandidatosClient {...props} />);
        fireEvent.click(screen.getByRole("button", { name: "Decidir" }));
        rerender(<TablaCandidatosClient {...props} candidatos={[{ ...candidato, estatus: EstatusPostulacion.EN_REVISION, version: 8 }]} />);
        expect(screen.getByRole("dialog")).toHaveAttribute("data-estatus", "EN_REVISION");
        expect(screen.getByRole("dialog")).toHaveAttribute("data-version", "8");
        rerender(<TablaCandidatosClient {...props} candidatos={[{ ...candidato, estatus: EstatusPostulacion.ACEPTADA, version: 9 }]} />);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(mocks.refresh).not.toHaveBeenCalled();
    });

    it("no usa el perfil actual cuando el snapshot no trae identidad", () => {
        render(<TablaCandidatosClient {...props} />);
        expect(screen.getByText("Candidato")).toBeInTheDocument();
        expect(screen.queryByText("Ana Perez")).not.toBeInTheDocument();
    });

    it("RN-POS-05 muestra el resumen de la copia que arma el servidor; sin resumen, los textos de respaldo", () => {
        const { rerender } = render(<TablaCandidatosClient {...props} />);
        expect(screen.getByText("React")).toBeInTheDocument();
        expect(screen.getByText(/Bio historica/)).toBeInTheDocument();
        rerender(<TablaCandidatosClient {...props} candidatos={[{ ...candidato, resumen: { nombre: "Ana Perez", bio: null, habilidades: [] } }]} />);
        expect(screen.queryByText("React")).not.toBeInTheDocument();
        expect(screen.getByText(/Sin biografía capturada/)).toBeInTheDocument();
        expect(screen.getByText("Ana Perez")).toBeInTheDocument();
    });

    it("RN-GEN-05 muestra al estudiante oculto como Usuario no disponible, sin matrícula ni enlace al expediente", () => {
        render(<TablaCandidatosClient {...props} candidatos={[oculto]} />);
        expect(screen.getByText("Usuario no disponible")).toBeInTheDocument();
        // HZ-54: la etiqueta, no el nombre interno
        expect(screen.getByText("Seleccionada")).toBeInTheDocument();
        expect(screen.queryByText(/Matrícula/)).not.toBeInTheDocument();
        expect(screen.queryByText(/Sin biografía capturada/)).not.toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Ver" })).not.toBeInTheDocument();
    });

    it("RN-GEN-05 no ofrece decidir sobre un estudiante oculto aunque la candidatura siga abierta", () => {
        render(<TablaCandidatosClient {...props} candidatos={[{ ...oculto, estatus: EstatusPostulacion.EN_REVISION }]} />);
        expect(screen.queryByRole("button", { name: "Decidir" })).not.toBeInTheDocument();
    });

    it("RN-CTA-12 la postulación cancelada por la baja aparece como Cancelada, con el motivo y en su propia pestaña", () => {
        render(<TablaCandidatosClient {...props} candidatos={[candidato, { ...oculto, id: 12, estatus: EstatusPostulacion.CANCELADA, canceladaPorBaja: true }]} />);
        expect(screen.getByText("Cancelada")).toBeInTheDocument();
        expect(screen.getByText("El estudiante se dio de baja")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Canceladas/ }));
        expect(screen.queryByText("Candidato")).not.toBeInTheDocument();
        expect(screen.getByText("Usuario no disponible")).toBeInTheDocument();
    });

    it("RN-CTA-12 sin canceladas por la baja no aparece la pestaña de canceladas", () => {
        render(<TablaCandidatosClient {...props} />);
        expect(screen.queryByRole("button", { name: /Canceladas/ })).not.toBeInTheDocument();
    });

    it("RN-CTA-12 si la cuenta del estudiante ya se borró, aparece como Estudiante dado de baja, sin expediente", () => {
        render(<TablaCandidatosClient {...props} candidatos={[{ ...oculto, dadoDeBaja: true }]} />);
        expect(screen.getByText("Estudiante dado de baja")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Ver" })).not.toBeInTheDocument();
        expect(screen.queryByText(/Matrícula/)).not.toBeInTheDocument();
    });
});
