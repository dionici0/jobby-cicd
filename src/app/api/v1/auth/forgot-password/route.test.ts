import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ programar: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/mail", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/auth/recuperacion", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/lib/auth/recuperacion")>()),
    programarEnlaceRecuperacion: mocks.programar,
}));

import { POST } from "./route";
import { RESPUESTA_RECUPERACION } from "@/lib/auth/recuperacion";

function peticion(cuerpo: unknown) {
    return new Request("http://localhost/api/v1/auth/forgot-password", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo),
    });
}

describe("POST /api/v1/auth/forgot-password (HZ-11)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it("HZ-11 en la app responde enseguida lo mismo, con el mismo código, exista o no el correo", async () => {
        for (const correo of ["ana@utchetumal.edu.mx", "nadie@utchetumal.edu.mx"]) {
            const respuesta = await POST(peticion({ email: correo }));
            expect(respuesta.status).toBe(200);
            expect(await respuesta.json()).toEqual({ success: true, message: RESPUESTA_RECUPERACION });
        }
        expect(mocks.programar).toHaveBeenCalledWith("ana@utchetumal.edu.mx", expect.any(String));
    });

    it("un correo mal escrito se rechaza sin buscarlo", async () => {
        const respuesta = await POST(peticion({ email: "no-es-correo" }));
        expect(respuesta.status).toBe(400);
        expect(mocks.programar).not.toHaveBeenCalled();
    });
});
