import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { register } from "./instrumentation";

let salir: ReturnType<typeof vi.spyOn>;
let registrarError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    salir = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    registrarError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("register (arranque del servidor)", () => {
    it("RN-CTA-15 arranca con las tres claves definidas", async () => {
        await register();
        expect(salir).not.toHaveBeenCalled();
    });

    it.each(["SESSION_SECRET", "ENCRYPTION_KEY", "POSTULAR_INTENT_SECRET"])(
        "RN-CTA-15 detiene el servidor y nombra %s si falta",
        async (nombre) => {
            vi.stubEnv(nombre, undefined);
            await register();
            expect(salir).toHaveBeenCalledWith(1);
            expect(registrarError).toHaveBeenCalledWith(
                expect.stringContaining(`Falta la variable de entorno ${nombre}`),
            );
        },
    );

    it("RN-CTA-15 detiene el servidor si ENCRYPTION_KEY no tiene 32 caracteres", async () => {
        vi.stubEnv("ENCRYPTION_KEY", "corta");
        await register();
        expect(salir).toHaveBeenCalledWith(1);
        expect(registrarError).toHaveBeenCalledWith(expect.stringContaining("exactamente 32 caracteres"));
    });

    it("HZ-87 en producción, sin ninguna clave de correo, avisa que no saldrán correos pero no detiene el servidor", async () => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", "");
        await register();
        expect(salir).not.toHaveBeenCalled();
        expect(registrarError).toHaveBeenCalledWith(expect.stringContaining("Falta ZEPTOMAIL_TOKEN"));
    });

    it("HZ-87 con una clave (ZeptoMail o Resend de respaldo), o fuera de producción, no avisa nada del correo", async () => {
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("ZEPTOMAIL_TOKEN", "clave");
        vi.stubEnv("RESEND_API_KEY", "");
        await register();
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", "re_clave");
        await register();
        vi.stubEnv("NODE_ENV", "development");
        vi.stubEnv("RESEND_API_KEY", "");
        await register();
        expect(registrarError).not.toHaveBeenCalled();
    });

    it("no revisa en el runtime edge del middleware, que no usa las claves", async () => {
        vi.stubEnv("NEXT_RUNTIME", "edge");
        vi.stubEnv("SESSION_SECRET", undefined);
        await register();
        expect(salir).not.toHaveBeenCalled();
    });
});
