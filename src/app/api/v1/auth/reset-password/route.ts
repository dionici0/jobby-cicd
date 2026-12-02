import { NextResponse } from "next/server";
import { z } from "zod";
import { restablecerConEnlace } from "@/lib/auth/restablecerContrasena";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/auth/reset-password — Cambia la contraseña con un token válido.
 * Misma función que resetPasswordAction (web), `restablecerConEnlace`: token de un solo uso, expira,
 * se consume en transacción atómica junto con el cambio de contraseña.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const parsed = z
            .object({
                token: z.string().min(1, "Token inválido o ausente"),
                passwordNueva: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
            })
            .safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
                { status: 400 }
            );
        }
        const { token, passwordNueva } = parsed.data;

        // La misma función que la web (RN-CTA-14, RN-CTA-17, RN-CTA-18, RN-ADM-02)
        const resultado = await restablecerConEnlace(token, passwordNueva);
        if (!resultado.ok) return NextResponse.json({ error: resultado.error }, { status: 400 });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error en POST /api/v1/auth/reset-password:", error);
        return NextResponse.json({ error: "Error al actualizar la contraseña" }, { status: 500 });
    }
}
