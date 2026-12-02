import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    session: vi.fn(), findUser: vi.fn(), desactivar: vi.fn(), reactivar: vi.fn(), cierres: vi.fn(), after: vi.fn(),
    alTerminar: vi.fn(async (trabajo: () => Promise<unknown>) => trabajo()),
    corregir: vi.fn(), revalidar: vi.fn(),
}));

vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@/lib/notificaciones/envioAlMomento", () => ({ enviarCorreosAlTerminar: mocks.alTerminar }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar, revalidateTag: vi.fn() }));
vi.mock("@/lib/cuentas/matricula", () => ({ corregirMatricula: mocks.corregir }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));
vi.mock("@/lib/cuentas/desactivacion", () => ({
    MAX_CARACTERES_MOTIVO: 500,
    desactivarCuenta: mocks.desactivar, reactivarCuenta: mocks.reactivar, procesarCierresDesactivacion: mocks.cierres,
}));

import { ErrorProcesoSeleccion } from "@/lib/postulaciones/transaccion";
import { corregirMatriculaAction, desactivarCuentaAction, reactivarCuentaAdminAction } from "./adminCuentas";

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 1 });
    mocks.findUser.mockResolvedValue({ id: 1, rol: "ADMIN", admin: { esSuperAdmin: false } });
    mocks.desactivar.mockResolvedValue({ trabajosCierre: [] });
    mocks.cierres.mockResolvedValue(undefined);
});

describe("acciones de la escuela sobre las cuentas (RN-ADM-05, DEC-045)", () => {
    it("RN-ADM-05 un admin desactiva una cuenta con su motivo", async () => {
        expect(await desactivarCuentaAction(7, "Fraude")).toEqual({ success: true });
        expect(mocks.desactivar).toHaveBeenCalledWith(1, 7, "Fraude");
    });

    it.each([
        ["sin sesión", () => mocks.session.mockResolvedValue(null)],
        ["un estudiante", () => mocks.findUser.mockResolvedValue({ id: 1, rol: "ESTUDIANTE", admin: null })],
        ["una empresa", () => mocks.findUser.mockResolvedValue({ id: 1, rol: "EMPRESA", admin: null })],
    ])("RN-ADM-05 %s no puede desactivar cuentas", async (_caso, preparar) => {
        preparar();
        expect(await desactivarCuentaAction(7, "Fraude")).toMatchObject({ error: expect.any(String) });
        expect(mocks.desactivar).not.toHaveBeenCalled();
    });

    it("RN-CTA-11 los candidatos de una empresa reciben su respuesta en cuanto termina la desactivación", async () => {
        mocks.desactivar.mockResolvedValue({ trabajosCierre: [930] });
        await desactivarCuentaAction(8, "Fraude");
        expect(mocks.after).toHaveBeenCalledOnce();
        await mocks.after.mock.calls[0][0]();
        expect(mocks.cierres).toHaveBeenCalledWith([930]);
        // RN-NOT-01 (revisión de KAN-29): los correos de los cierres salen cuando cada lote ya se confirmó
        expect(mocks.alTerminar).toHaveBeenCalledOnce();
    });

    it.each([[0, "x"], [-3, "x"], [1.5, "x"], ["7", "x"], [7, "m".repeat(501)]])("valida la entrada (%j)", async (usuarioId, motivo) => {
        expect(await desactivarCuentaAction(usuarioId as number, motivo)).toMatchObject({ error: expect.any(String) });
        expect(mocks.desactivar).not.toHaveBeenCalled();
    });

    it("muestra el error de la regla, no uno interno", async () => {
        mocks.desactivar.mockRejectedValue(new ErrorProcesoSeleccion("Esta cuenta ya está desactivada."));
        expect(await desactivarCuentaAction(7, "Fraude")).toEqual({ error: "Esta cuenta ya está desactivada." });
    });

    it("RN-CTA-11 un admin reactiva una cuenta", async () => {
        expect(await reactivarCuentaAdminAction(7, "")).toEqual({ success: true });
        expect(mocks.reactivar).toHaveBeenCalledWith(1, 7, "");
    });
});

describe("corregir la matrícula desde el panel (RN-CTA-20)", () => {
    it("RN-CTA-20 un admin corrige la matrícula con su motivo y se actualizan la ficha y la Configuración del estudiante", async () => {
        expect(await corregirMatriculaAction(42, "2300012345", "Error de captura")).toEqual({ success: true });
        expect(mocks.corregir).toHaveBeenCalledWith(1, 42, "2300012345", "Error de captura");
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin/estudiantes", "layout");
        expect(mocks.revalidar).toHaveBeenCalledWith("/configuracion");
    });

    it.each([
        ["sin sesión", () => mocks.session.mockResolvedValue(null)],
        ["un estudiante", () => mocks.findUser.mockResolvedValue({ id: 1, rol: "ESTUDIANTE", admin: null })],
    ])("RN-CTA-20 %s no puede corregir matrículas", async (_caso, preparar) => {
        preparar();
        expect(await corregirMatriculaAction(42, "2300012345", "Error")).toMatchObject({ error: expect.any(String) });
        expect(mocks.corregir).not.toHaveBeenCalled();
    });

    it("RN-CTA-20 el error de la corrección llega tal cual a la escuela", async () => {
        mocks.corregir.mockRejectedValue(new ErrorProcesoSeleccion("Esa matrícula ya la usa otra cuenta."));
        expect(await corregirMatriculaAction(42, "2300012345", "Error")).toEqual({ error: "Esa matrícula ya la usa otra cuenta." });
    });
});
