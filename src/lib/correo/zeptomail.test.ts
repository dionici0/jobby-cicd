import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { URL_API_ZEPTOMAIL, claveAntiduplicados, enviarConZeptoMail } from "./zeptomail";

const TOKEN = "clave-secreta-de-prueba";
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
    vi.stubEnv("ZEPTOMAIL_API_URL", "");
    vi.stubEnv("CORREO_REMITENTE", "");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

describe("claveAntiduplicados", () => {
    it("da siempre la misma clave con forma de UUID versión 5 para el mismo texto", () => {
        const clave = claveAntiduplicados("joby-outbox:postulacion-estatus:1:NO_SELECCIONADO:3");
        expect(clave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        expect(clave).toBe(claveAntiduplicados("joby-outbox:postulacion-estatus:1:NO_SELECCIONADO:3"));
        expect(clave).not.toBe(claveAntiduplicados("joby-outbox:postulacion-estatus:2:NO_SELECCIONADO:3"));
        expect(clave.length).toBeLessThanOrEqual(100);
    });
});

describe("enviarConZeptoMail", () => {
    it("DEC-066 manda el correo al API de ZeptoMail con el remitente de Joby y sin rastreo", async () => {
        fetchMock.mockResolvedValue(respuesta(201, { data: [{ code: "EM_104", message: "OK" }], message: "OK", request_id: "req-1" }));

        expect(await enviarConZeptoMail(envio, TOKEN)).toEqual({ success: true, id: "req-1" });

        const [url, opciones] = fetchMock.mock.calls[0];
        expect(url).toBe(URL_API_ZEPTOMAIL);
        expect(opciones?.method).toBe("POST");
        expect(opciones?.headers).toMatchObject({
            Authorization: `Zoho-enczapikey ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json",
        });
        expect(JSON.parse(String(opciones?.body))).toEqual({
            from: { address: "no-reply@jobychetumal.online", name: "Joby" },
            to: [{ email_address: { address: envio.to } }],
            subject: "Asunto",
            htmlbody: "<p>Hola</p>",
            textbody: "Hola",
            track_opens: false,
            track_clicks: false,
        });
        expect(opciones?.signal).toBeInstanceOf(AbortSignal);
    });

    it("acepta la clave copiada con su prefijo, y la dirección del API y el remitente configurables", async () => {
        vi.stubEnv("ZEPTOMAIL_API_URL", "https://api.zeptomail.com/v1.1/email");
        vi.stubEnv("CORREO_REMITENTE", "no-reply@utchetumal.test");
        fetchMock.mockResolvedValue(respuesta(200, { request_id: "req-2" }));

        await enviarConZeptoMail(envio, `Zoho-enczapikey ${TOKEN}`);

        const [url, opciones] = fetchMock.mock.calls[0];
        expect(url).toBe("https://api.zeptomail.com/v1.1/email");
        expect(opciones?.headers).toMatchObject({ Authorization: `Zoho-enczapikey ${TOKEN}` });
        expect(JSON.parse(String(opciones?.body)).from).toEqual({ address: "no-reply@utchetumal.test", name: "Joby" });
    });

    it("manda la clave antiduplicados solo si se pasa", async () => {
        fetchMock.mockResolvedValue(respuesta(201, { request_id: "req-3" }));
        await enviarConZeptoMail({ ...envio, idempotencyKey: "clave-1" }, TOKEN);
        expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).idempotency_key).toBe("clave-1");
    });

    it("toma como enviado un correo que Zoho ya recibió con la misma clave", async () => {
        fetchMock.mockResolvedValue(respuesta(409, {
            code: "TM_7001", details: [{ code: "SM_158", message: "Duplicate idempotency key found." }], message: "Request Denied",
        }));
        expect(await enviarConZeptoMail({ ...envio, idempotencyKey: "clave-1" }, TOKEN)).toEqual({ success: true, id: undefined });
    });

    it.each([
        [400, { data: { error_code: "TM_3004", message: "Invalid request" }, message: "error" }, "ZeptoMail respondió 400 (TM_3004): Invalid request"],
        [422, { error: { code: "TM_3501", details: [{ code: "GE_122", message: "Invalid value found", target: "from" }], message: "Unprocessable Entity" } },
            "ZeptoMail respondió 422 (TM_3501/GE_122): Invalid value found"],
        [403, { code: "TM_7001", details: [{ code: "SM_133", message: "Credits exhausted" }], message: "Request Denied" },
            "ZeptoMail respondió 403 (TM_7001/SM_133): Credits exhausted"],
        [401, undefined, "ZeptoMail respondió 401: sin detalle"],
    ])("devuelve el error %i de Zoho con su código y su mensaje", async (status, cuerpo, error) => {
        fetchMock.mockResolvedValue(respuesta(status, cuerpo));
        expect(await enviarConZeptoMail(envio, TOKEN)).toEqual({ success: false, error });
    });

    it("un duplicado sin clave propia sigue siendo un error", async () => {
        fetchMock.mockResolvedValue(respuesta(409, { code: "TM_7001", details: [{ code: "SM_158", message: "Duplicate idempotency key found." }] }));
        expect((await enviarConZeptoMail(envio, TOKEN)).success).toBe(false);
    });

    it("avisa si no pudo conectar o si ZeptoMail no respondió a tiempo", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
        expect(await enviarConZeptoMail(envio, TOKEN)).toEqual({ success: false, error: "No se pudo conectar con ZeptoMail: fetch failed" });

        fetchMock.mockRejectedValueOnce(new DOMException("The operation timed out.", "TimeoutError"));
        expect(await enviarConZeptoMail(envio, TOKEN)).toEqual({ success: false, error: "ZeptoMail no respondió en 10 segundos." });
    });

    it("una clave pegada con salto de línea no llega a fetch, y el error no la lleva", async () => {
        const resultado = await enviarConZeptoMail(envio, `${TOKEN}\nresto`);
        expect(resultado.success).toBe(false);
        expect(JSON.stringify(resultado)).not.toContain(TOKEN);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("si fetch nombra la clave en su error, se tapa", async () => {
        fetchMock.mockRejectedValueOnce(new TypeError(`Headers.append: "Zoho-enczapikey ${TOKEN}" is an invalid header value.`));
        const resultado = await enviarConZeptoMail(envio, TOKEN);
        expect(JSON.stringify(resultado)).not.toContain(TOKEN);
        expect(resultado).toMatchObject({ success: false, error: expect.stringContaining("[clave]") });
    });

    it("nunca pone la clave en el error", async () => {
        fetchMock.mockResolvedValue(respuesta(500, { message: "Internal error" }));
        const resultado = await enviarConZeptoMail(envio, TOKEN);
        expect(JSON.stringify(resultado)).not.toContain(TOKEN);
    });
});
