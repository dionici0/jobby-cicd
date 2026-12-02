import { NextResponse } from "next/server";
import { z } from "zod";
import { registroDelAcceso } from "@/lib/registro/accesoPendiente";
import { reenviarCodigo } from "@/lib/registro/codigoVerificacion";

export const dynamic = "force-dynamic";

const SIN_ACCESO = "Inicia sesión para terminar de verificar tu correo.";

/**
 * POST /api/v1/auth/verify-otp/reenviar — Reenvía el código OTP (con cooldown).
 * Misma lógica que reenviarOTPAction (web) adaptada a móvil. Pide el `tokenVerificacion` que da el
 * login: con solo el correo nadie gasta los reenvíos de otra persona (HZ-93).
 */
export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const parsed = z.object({ tokenVerificacion: z.string().min(1) }).safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: SIN_ACCESO }, { status: 400 });
        }

        const user = await registroDelAcceso(parsed.data.tokenVerificacion, "app");
        if (!user) return NextResponse.json({ error: SIN_ACCESO }, { status: 401 });

        const resultado = await reenviarCodigo(user);
        if (!resultado.ok) {
            // 429: hay que esperar; 409: otro reenvío se adelantó y el código ya salió; 502: el correo no salió
            const estado = resultado.bloqueado || resultado.tiempo_restante ? 429 : resultado.yaEnviado ? 409 : 502;
            return NextResponse.json(
                { error: resultado.error, tiempo_restante: resultado.tiempo_restante, bloqueado: resultado.bloqueado ?? false },
                { status: estado }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error en POST /api/v1/auth/verify-otp/reenviar:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
