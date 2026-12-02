import { test } from "@playwright/test";
import { E2E } from "./entorno";

// Lectura del ZeptoMail falso: los códigos de verificación y los avisos que Joby manda en cada prueba.

export type Correo = { id: number; para: string; asunto: string; texto: string; fecha: string };

export async function correos(): Promise<Correo[]> {
    return (await fetch(`${E2E.correoFalso}/lista`)).json();
}

export async function ultimoCorreoId(): Promise<number> {
    return (await correos()).at(-1)?.id ?? 0;
}

/** Espera un correo para `para` posterior a `despuesDe` que cumpla `filtro` (hasta 15 s). */
export async function esperarCorreo(para: string, despuesDe = 0, filtro: (c: Correo) => boolean = () => true): Promise<Correo> {
    for (let i = 0; i < 30; i++) {
        const encontrado = (await correos()).filter((c) => c.para === para && c.id > despuesDe && filtro(c)).at(-1);
        if (encontrado) return encontrado;
        await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`No llegó el correo esperado a ${para}`);
}

/** El último código de 6 dígitos que Joby mandó a ese correo. */
export async function codigoDe(para: string, despuesDe = 0): Promise<string> {
    const correo = await esperarCorreo(para, despuesDe, (c) => /\b\d{6}\b/.test(c.texto));
    return correo.texto.match(/\b(\d{6})\b/)![1];
}

/** Adjunta al reporte los correos que salieron desde `desdeId`. */
export async function mostrarCorreos(desdeId: number): Promise<Correo[]> {
    const nuevos = (await correos()).filter((c) => c.id > desdeId);
    const cuerpo = nuevos.length ? nuevos.map((c) => `#${c.id} → ${c.para}\n   ${c.asunto}`).join("\n") : "(no salió ningún correo)";
    await test.info().attach("Correos enviados", { body: cuerpo, contentType: "text/plain" });
    return nuevos;
}
