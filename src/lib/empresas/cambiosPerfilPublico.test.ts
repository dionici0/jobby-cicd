import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
    DIAS_AVISO_PERFIL_EDITADO, diferencias, huellaImagen, registraCambiosDePerfil, registrarEdicionPerfilPublico, textoPerfilEditado,
} from "./cambiosPerfilPublico";

describe("registro de cambios del perfil público (DEC-092)", () => {
    it("DEC-092 se registra desde la primera aprobación", () => {
        expect(registraCambiosDePerfil({ primeraAprobacionAt: new Date("2026-10-01") })).toBe(true);
        expect(registraCambiosDePerfil({ primeraAprobacionAt: null })).toBe(false);
    });

    it("DEC-092 guarda solo lo que cambió, con cómo estaba y cómo quedó", () => {
        expect(diferencias({ descripcion: "Hotel", sitioWeb: null }, { descripcion: "Hotel boutique", sitioWeb: null }))
            .toEqual({ antes: { descripcion: "Hotel" }, despues: { descripcion: "Hotel boutique" } });
        expect(diferencias({ telefono: "9831234567" }, { telefono: "9831234567" })).toBeNull();
    });

    it("DEC-092 de una imagen guarda su huella (SHA-256 de sus bytes), no la imagen", () => {
        const bytes = Buffer.from("imagen-png");
        expect(huellaImagen(`data:image/png;base64,${bytes.toString("base64")}`)).toBe(createHash("sha256").update(bytes).digest("hex"));
        expect(huellaImagen(null)).toBeNull();
    });

    it("DEC-092 el aviso de la lista dura 7 días y cuenta en días de Chetumal", () => {
        expect(DIAS_AVISO_PERFIL_EDITADO).toBe(7);
        const ahora = new Date("2026-11-30T18:00:00Z");
        expect(textoPerfilEditado(new Date("2026-11-30T15:00:00Z"), ahora)).toBe("Editó su perfil hoy");
        expect(textoPerfilEditado(new Date("2026-11-29T18:00:00Z"), ahora)).toBe("Editó su perfil hace 1 día");
        expect(textoPerfilEditado(new Date("2026-11-27T18:00:00Z"), ahora)).toBe("Editó su perfil hace 3 días");
    });

    it("DEC-092 antes de la primera aprobación, o sin cambios, no escribe en la bitácora", async () => {
        const cliente = { bitacoraAdmin: { create: vi.fn() }, admin: { findUnique: vi.fn() } };
        const cambio = { antes: { telefono: null }, despues: { telefono: "9831234567" } };
        await registrarEdicionPerfilPublico(cliente as never, { id: 19, primeraAprobacionAt: null }, cambio);
        await registrarEdicionPerfilPublico(cliente as never, { id: 19, primeraAprobacionAt: new Date() }, null);
        expect(cliente.bitacoraAdmin.create).not.toHaveBeenCalled();

        await registrarEdicionPerfilPublico(cliente as never, { id: 19, primeraAprobacionAt: new Date() }, cambio);
        expect(cliente.bitacoraAdmin.create).toHaveBeenCalledWith({ data: expect.objectContaining({
            actorTipo: "EMPRESA", accion: "EMPRESA_PERFIL_PUBLICO_EDITADO", objetivoTipo: "EMPRESA", objetivoId: 19, ...cambio,
        }) });
    });
});
