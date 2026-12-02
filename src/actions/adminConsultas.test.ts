import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    session: vi.fn(), usuario: vi.fn(), marcar: vi.fn(), regresar: vi.fn(), revalidar: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidar }));
vi.mock("@/lib/session", () => ({ getSession: mocks.session }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.usuario } } }));
vi.mock("@/lib/soporte/atenderConsulta", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/soporte/atenderConsulta")>()),
    marcarConsultaAtendida: mocks.marcar,
    regresarConsultaAPendientes: mocks.regresar,
}));

import { ErrorConsulta } from "@/lib/soporte/atenderConsulta";
import { marcarConsultaAtendidaAction, regresarConsultaAPendientesAction } from "./adminConsultas";

const ADMIN = { id: 3, nombre: "Laura", apellidoPaterno: "Pérez", esSuperAdmin: false };

beforeEach(() => {
    vi.resetAllMocks();
    mocks.session.mockResolvedValue({ userId: 70 });
    mocks.usuario.mockResolvedValue({ rol: "ADMIN", admin: ADMIN });
    mocks.marcar.mockResolvedValue(undefined);
    mocks.regresar.mockResolvedValue(undefined);
});

describe("RN-NOT-10 acciones de la bandeja de consultas (DEC-056)", () => {
    it("RN-NOT-10 cualquier admin marca una consulta como atendida y la bandeja se pone al día", async () => {
        expect(await marcarConsultaAtendidaAction(41)).toEqual({ success: true });
        expect(mocks.marcar).toHaveBeenCalledWith(ADMIN, 41);
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin/consultas", "layout");
        expect(mocks.revalidar).toHaveBeenCalledWith("/admin");
    });

    it("RN-NOT-10 y la regresa a pendientes", async () => {
        expect(await regresarConsultaAPendientesAction(41)).toEqual({ success: true });
        expect(mocks.regresar).toHaveBeenCalledWith(ADMIN, 41);
    });

    it("RN-NOT-10 sin sesión de admin no cambia nada", async () => {
        mocks.session.mockResolvedValue(null);
        expect(await marcarConsultaAtendidaAction(41)).toEqual({ error: "No autorizado." });
        mocks.session.mockResolvedValue({ userId: 5 });
        mocks.usuario.mockResolvedValue({ rol: "EMPRESA", admin: null });
        expect(await marcarConsultaAtendidaAction(41)).toEqual({ error: "No tienes permisos para esta acción administrativa." });
        expect(mocks.marcar).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 un id que no es número entero no llega a la base", async () => {
        expect(await marcarConsultaAtendidaAction(-1)).toEqual({ error: "Consulta no válida." });
        expect(await marcarConsultaAtendidaAction("41" as never)).toEqual({ error: "Consulta no válida." });
        expect(await marcarConsultaAtendidaAction(2_147_483_648)).toEqual({ error: "Consulta no válida." });
        expect(mocks.marcar).not.toHaveBeenCalled();
    });

    it("RN-NOT-10 si otro admin se adelantó, devuelve su mensaje", async () => {
        mocks.marcar.mockRejectedValue(new ErrorConsulta("Esta consulta ya estaba marcada como atendida."));
        expect(await marcarConsultaAtendidaAction(41)).toEqual({ error: "Esta consulta ya estaba marcada como atendida." });
        expect(mocks.revalidar).not.toHaveBeenCalled();
    });

    it("un error inesperado no se le muestra al admin", async () => {
        const consola = vi.spyOn(console, "error").mockImplementation(() => {});
        mocks.regresar.mockRejectedValue(new Error("conexión perdida"));
        expect(await regresarConsultaAPendientesAction(41)).toEqual({ error: "No se pudo regresar la consulta a pendientes." });
        consola.mockRestore();
    });
});
