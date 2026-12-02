import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { URL_API_RESEND, enviarConResend } from "./resend";

const CLAVE = "re_clave_secreta_de_prueba";
const envio = { to: "estudiante@example.test", subject: "Asunto", html: "<p>Hola</p>", texto: "Hola" };
const fetchMock = vi.fn<typeof fetch>();

function respuesta(status: number, cuerpo?: unknown) {
    return new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
        status, headers: { "Content-Type": "application/json" },
    });
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("CORREO_REMITENTE", "");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("enviarConResend (respaldo mientras ZeptoMail no está listo)", () => {
    it("manda el correo al API de Resend con el remitente de Joby, el HTML y el texto", async () => {
        fetchMock.mockResolvedValue(respuesta(200, { id: "re-1" }));

        expect(await enviarConResend(envio, CLAVE)).toEqual({ success: true, id: "re-1" });

        const [url, opciones] = fetchMock.mock.calls[0];
        expect(url).toBe(URL_API_RESEND);
        expect(opciones?.method).toBe("POST");
        expect(opciones?.headers).toEqual({ Authorization: `Bearer ${CLAVE}`, "Content-Type": "application/json" });
        expect(JSON.parse(String(opciones?.body))).toEqual({
            from: "Joby <no-reply@jobychetumal.online>",
            to: [envio.to],
            subject: "Asunto",
            html: "<p>Hola</p>",
            text: "Hola",
        });
        expect(opciones?.signal).toBeInstanceOf(AbortSignal);
    });

    it("manda la clave antiduplicados en el encabezado Idempotency-Key y respeta CORREO_REMITENTE", async () => {
        vi.stubEnv("CORREO_REMITENTE", "no-reply@utchetumal.test");
        fetchMock.mockResolvedValue(respuesta(200, { id: "re-2" }));

        await enviarConResend({ ...envio, idempotencyKey: "clave-1" }, CLAVE);

        const opciones = fetchMock.mock.calls[0][1];
        expect(opciones?.headers).toMatchObject({ "Idempotency-Key": "clave-1" });
        expect(JSON.parse(String(opciones?.body)).from).toBe("Joby <no-reply@utchetumal.test>");
    });

    it("toma como enviado un correo cuya clave ya se usó con otro contenido", async () => {
        fetchMock.mockResolvedValue(respuesta(409, { statusCode: 409, name: "invalid_idempotent_request", message: "…" }));
        expect(await enviarConResend({ ...envio, idempotencyKey: "clave-1" }, CLAVE)).toEqual({ success: true, id: undefined });
    });

    it.each([
        [409, { statusCode: 409, name: "concurrent_idempotent_requests", message: "There is another request in progress" },
            "Resend respondió 409 (concurrent_idempotent_requests): There is another request in progress"],
        [429, { statusCode: 429, name: "daily_quota_exceeded", message: "You have exceeded your daily email sending quota." },
            "Resend respondió 429 (daily_quota_exceeded): You have exceeded your daily email sending quota."],
        [403, { statusCode: 403, name: "validation_error", message: "The jobychetumal.online domain is not verified." },
            "Resend respondió 403 (validation_error): The jobychetumal.online domain is not verified."],
        [500, undefined, "Resend respondió 500: sin detalle"],
    ])("devuelve el error %i de Resend con su nombre y su mensaje", async (status, cuerpo, error) => {
        fetchMock.mockResolvedValue(respuesta(status, cuerpo));
        expect(await enviarConResend({ ...envio, idempotencyKey: "clave-1" }, CLAVE)).toEqual({ success: false, error });
    });

    it("avisa si no pudo conectar o si Resend no respondió a tiempo", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
        expect(await enviarConResend(envio, CLAVE)).toEqual({ success: false, error: "No se pudo conectar con Resend: fetch failed" });

        fetchMock.mockRejectedValueOnce(new DOMException("The operation timed out.", "TimeoutError"));
        expect(await enviarConResend(envio, CLAVE)).toEqual({ success: false, error: "Resend no respondió en 10 segundos." });
    });

    it("una clave con espacios o saltos de línea no llega a fetch, y ningún error lleva la clave", async () => {
        const conSalto = await enviarConResend(envio, `${CLAVE}\nresto`);
        expect(conSalto.success).toBe(false);
        expect(JSON.stringify(conSalto)).not.toContain(CLAVE);
        expect(fetchMock).not.toHaveBeenCalled();

        fetchMock.mockRejectedValueOnce(new TypeError(`Headers.append: "Bearer ${CLAVE}" is an invalid header value.`));
        const conError = await enviarConResend(envio, CLAVE);
        expect(JSON.stringify(conError)).not.toContain(CLAVE);
        expect(conError).toMatchObject({ success: false, error: expect.stringContaining("[clave]") });
    });
});
