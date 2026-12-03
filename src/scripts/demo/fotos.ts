import fs from "node:fs";
import { DIR_FOTOS, archivoDeFoto } from "./imagenes";
import { FOTOS_DEMO, type FotoDemo } from "./reglas";

// `npm run demo:fotos`: baja las fotos de las empresas de la siembra (CC0, de StockSnap; ver `datos/fotos.json`, que
// guarda su id de Openverse) a una carpeta fuera del repositorio. Las que ya están no se vuelven a bajar.

const AGENTE = "joby-siembra-demo/1.0";
const EN_PARALELO = 4;

/** Un JPEG empieza con FF D8 FF. */
function esJpeg(contenido: Buffer): boolean {
    return contenido.length > 3 && contenido[0] === 0xff && contenido[1] === 0xd8 && contenido[2] === 0xff;
}

async function bajar(foto: FotoDemo): Promise<"bajada" | "ya estaba"> {
    const destino = archivoDeFoto(foto);
    if (fs.existsSync(destino)) return "ya estaba";
    const respuesta = await fetch(foto.url, { headers: { "User-Agent": AGENTE } });
    if (!respuesta.ok) throw new Error(`${foto.url}: respondió ${respuesta.status}`);
    const contenido = Buffer.from(await respuesta.arrayBuffer());
    if (!esJpeg(contenido)) throw new Error(`${foto.url}: no es un JPEG`);
    fs.writeFileSync(`${destino}.parcial`, contenido);
    fs.renameSync(`${destino}.parcial`, destino);
    return "bajada";
}

async function main() {
    fs.mkdirSync(DIR_FOTOS, { recursive: true });
    const unicas = [...new Map(Object.values(FOTOS_DEMO).flatMap((f) => [...f.fotos, ...(f.banner ? [f.banner] : [])]).map((f) => [f.url, f])).values()];
    const conteo = { bajada: 0, "ya estaba": 0 };
    const errores: string[] = [];
    for (let i = 0; i < unicas.length; i += EN_PARALELO) {
        const lote = await Promise.allSettled(unicas.slice(i, i + EN_PARALELO).map(bajar));
        for (const r of lote) {
            if (r.status === "fulfilled") conteo[r.value]++;
            else errores.push(r.reason instanceof Error ? r.reason.message : String(r.reason));
        }
    }
    console.log(`Fotos en ${DIR_FOTOS}: ${conteo.bajada} bajadas, ${conteo["ya estaba"]} ya estaban, ${errores.length} con error.`);
    for (const e of errores) console.error(`  ❌ ${e}`);
    if (errores.length) process.exitCode = 1;
}

main().catch((e) => {
    console.error(`❌ ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
});
