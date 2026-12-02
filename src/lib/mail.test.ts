import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FALTA_CLAVE_CORREO, sendEmail } from "./mail";
import { enviarConResend } from "@/lib/correo/resend";
import { enviarConZeptoMail } from "@/lib/correo/zeptomail";

vi.mock("@/lib/correo/zeptomail", () => ({ enviarConZeptoMail: vi.fn() }));
vi.mock("@/lib/correo/resend", () => ({ enviarConResend: vi.fn() }));
const enviar = vi.mocked(enviarConZeptoMail);
const enviarResend = vi.mocked(enviarConResend);

const TOKEN = "clave-secreta-de-prueba";
const mail = {
    to: "student@example.test",
    subject: "Actualización de candidatura",
    title: "Tu candidatura",
    message: "Primera línea\nSegunda línea",
};

beforeEach(() => {
    enviar.mockReset();
    enviar.mockResolvedValue({ success: true, id: "req-1" });
    enviarResend.mockReset();
    enviarResend.mockResolvedValue({ success: true, id: "re-1" });
    vi.stubEnv("ZEPTOMAIL_TOKEN", TOKEN);
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://joby.test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("sendEmail", () => {
    it("RN-NOT-01 arma el correo con la plantilla y lo manda por ZeptoMail", async () => {
        expect(await sendEmail({ ...mail, buttonText: "Ver", buttonUrl: "/mis-postulaciones", idempotencyKey: "clave" }))
            .toEqual({ success: true, id: "req-1" });

        const [envio, token] = enviar.mock.calls[0];
        expect(token).toBe(TOKEN);
        expect(envio).toMatchObject({ to: mail.to, subject: mail.subject, idempotencyKey: "clave" });
        expect(envio.html).toContain(mail.title);
        expect(envio.html).toContain('href="https://joby.test/mis-postulaciones"');
        expect(envio.texto).toContain("Ver: https://joby.test/mis-postulaciones");
    });

    it("RN-NOT-01 HZ-71 un texto con HTML sale escapado", async () => {
        await sendEmail({ ...mail, message: '<a href="https://ejemplo.com">Confirma tus datos aquí</a>' });
        const { html } = enviar.mock.calls[0][0];
        expect(html).not.toContain('<a href="https://ejemplo.com">');
        expect(html).toContain("&lt;a href=");
    });

    it("HZ-71 quita el botón que no lleva a Joby y manda el correo sin él", async () => {
        await sendEmail({ ...mail, buttonText: "Confirma", buttonUrl: "https://ejemplo.com/phishing" });
        const { html, texto } = enviar.mock.calls[0][0];
        expect(html).not.toContain("ejemplo.com");
        expect(html).not.toContain("Confirma");
        expect(texto).not.toContain("ejemplo.com");
        expect(console.warn).toHaveBeenCalled();
    });

    it("deja el asunto en una sola línea", async () => {
        await sendEmail({ ...mail, subject: "Actualización: Vacante\r\nBcc: alguien@ejemplo.com" });
        expect(enviar.mock.calls[0][0].subject).toBe("Actualización: Vacante Bcc: alguien@ejemplo.com");
    });

    it("pasa el código y la nota a la plantilla", async () => {
        await sendEmail({ ...mail, codigo: "654321", nota: "Vence en 15 minutos." });
        expect(enviar.mock.calls[0][0].html).toContain("654321</span>");
        expect(enviar.mock.calls[0][0].texto).toContain("Código: 654321\n\nVence en 15 minutos.");
    });

    it("devuelve y registra el error de ZeptoMail", async () => {
        enviar.mockResolvedValue({ success: false, error: "ZeptoMail respondió 400: Invalid request" });
        expect(await sendEmail(mail)).toEqual({ success: false, error: "ZeptoMail respondió 400: Invalid request" });
        expect(console.error).toHaveBeenCalledWith("[correo] No se pudo enviar:", "ZeptoMail respondió 400: Invalid request");
    });

    it.each([new Error("Algo falló"), "texto suelto", null])("no lanza si algo inesperado falla: %j", async (error) => {
        enviar.mockRejectedValue(error);
        expect(await sendEmail(mail)).toEqual({
            success: false, error: error instanceof Error ? error.message : "Error al enviar el correo.",
        });
    });

    it("sin ZEPTOMAIL_TOKEN y con RESEND_API_KEY, manda el mismo correo por Resend (respaldo)", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", " re_clave ");

        expect(await sendEmail({ ...mail, idempotencyKey: "clave" })).toEqual({ success: true, id: "re-1" });
        expect(enviar).not.toHaveBeenCalled();
        const [envio, clave] = enviarResend.mock.calls[0];
        expect(clave).toBe("re_clave");
        expect(envio).toMatchObject({ to: mail.to, subject: mail.subject, idempotencyKey: "clave" });
        expect(envio.html).toContain(mail.title);
    });

    it("con las dos claves, ZeptoMail tiene prioridad", async () => {
        vi.stubEnv("RESEND_API_KEY", "re_clave");
        await sendEmail(mail);
        expect(enviar).toHaveBeenCalledTimes(1);
        expect(enviarResend).not.toHaveBeenCalled();
    });

    it("devuelve y registra el error de Resend", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("RESEND_API_KEY", "re_clave");
        enviarResend.mockResolvedValue({ success: false, error: "Resend respondió 429 (daily_quota_exceeded): …" });
        expect(await sendEmail(mail)).toEqual({ success: false, error: "Resend respondió 429 (daily_quota_exceeded): …" });
        expect(console.error).toHaveBeenCalledWith("[correo] No se pudo enviar:", "Resend respondió 429 (daily_quota_exceeded): …");
    });

    it("HZ-87 sin ninguna clave, fuera de producción, muestra el correo en la terminal y no lo envía", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "");
        vi.stubEnv("NODE_ENV", "development");

        expect(await sendEmail({ ...mail, codigo: "111222" })).toEqual({ success: true, id: undefined });
        expect(enviar).not.toHaveBeenCalled();
        expect(enviarResend).not.toHaveBeenCalled();
        expect(console.info).toHaveBeenCalledWith(expect.stringContaining("Código: 111222"));
    });

    it("HZ-87 sin ninguna clave, en producción, falla con un error claro", async () => {
        vi.stubEnv("ZEPTOMAIL_TOKEN", "  ");
        vi.stubEnv("RESEND_API_KEY", " ");
        vi.stubEnv("NODE_ENV", "production");

        expect(await sendEmail(mail)).toEqual({ success: false, error: FALTA_CLAVE_CORREO });
        expect(enviar).not.toHaveBeenCalled();
        expect(enviarResend).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledWith(`[correo] ${FALTA_CLAVE_CORREO}`);
    });
});
