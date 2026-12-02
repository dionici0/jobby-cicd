import { NextResponse } from "next/server";
import { z } from "zod";
import { RESPUESTA_RECUPERACION, programarEnlaceRecuperacion } from "@/lib/auth/recuperacion";

export const dynamic = "force-dynamic";

function buildAppUrl(request: Request) {
    return (
        process.env.NEXT_PUBLIC_APP_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL
            ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
            : process.env.VERCEL_URL
              ? `https://${process.env.VERCEL_URL}`
              : new URL(request.url).origin)
    );
}

/**
 * POST /api/v1/auth/forgot-password — Solicita el enlace de recuperación. Misma lógica que la web
 * (`programarEnlaceRecuperacion`): la respuesta es la misma, y tarda lo mismo, exista o no el correo,
 * aunque se haya pedido hace poco o no se pueda enviar (HZ-11).
 */
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    const parsed = z.object({ email: z.string().email("Correo inválido") }).safeParse(body);
    if (!parsed.success) {
        return NextResponse.json({ error: "Por favor introduce un correo válido." }, { status: 400 });
    }
    programarEnlaceRecuperacion(parsed.data.email.toLowerCase().trim(), buildAppUrl(request));
    return NextResponse.json({ success: true, message: RESPUESTA_RECUPERACION });
}
