// ZeptoMail falso para las pruebas: guarda cada correo que Joby manda y deja verlo. Nunca envía nada.
//   POST /v1.1/email      lo que llama Joby (ZEPTOMAIL_API_URL)
//   GET  /lista           JSON con todos los correos (id, para, asunto, texto, fecha)
//   GET  /correo/N        el HTML del correo N
//   GET  /bandeja?para=x  página con los correos de x
import http from "node:http";

const correos = [];
const escapar = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1:3048");
    if (req.method === "POST" && url.pathname === "/v1.1/email") {
        let cuerpo = "";
        req.on("data", (d) => (cuerpo += d));
        req.on("end", () => {
            const datos = JSON.parse(cuerpo);
            const id = correos.length + 1;
            correos.push({
                id,
                para: datos.to?.[0]?.email_address?.address,
                asunto: datos.subject,
                html: datos.htmlbody,
                texto: datos.textbody,
                fecha: new Date().toISOString(),
            });
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ request_id: `falso-${id}`, data: [{ code: "EM_000", message: "OK" }] }));
        });
        return;
    }
    if (url.pathname === "/lista") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        return res.end(JSON.stringify(correos.map(({ id, para, asunto, texto, fecha }) => ({ id, para, asunto, texto, fecha }))));
    }
    const m = url.pathname.match(/^\/correo\/(\d+)$/);
    if (m && correos[Number(m[1]) - 1]) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(correos[Number(m[1]) - 1].html);
    }
    if (url.pathname === "/bandeja") {
        const para = url.searchParams.get("para");
        const lista = correos.filter((c) => !para || c.para === para).reverse();
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(`<!doctype html><meta charset="utf-8"><title>Bandeja de prueba</title>
<body style="font-family:system-ui;margin:24px"><h2>Bandeja de prueba${para ? ` de ${escapar(para)}` : ""}</h2>
<p style="color:#666">Correos que Joby envió durante la prueba (ZeptoMail falso, no sale nada a internet).</p>
<ul>${lista.map((c) => `<li style="margin:6px 0"><a href="/correo/${c.id}">${escapar(c.asunto)}</a> <small>${escapar(c.para)}</small></li>`).join("")}</ul></body>`);
    }
    res.writeHead(404);
    res.end();
}).listen(3048, "127.0.0.1", () => console.log("ZeptoMail falso en http://127.0.0.1:3048"));
