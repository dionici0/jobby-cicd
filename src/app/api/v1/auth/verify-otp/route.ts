import { NextResponse } from "next/server";
import { z } from "zod";
import { signSessionToken } from "@/lib/session";
import { registroDelAcceso } from "@/lib/registro/accesoPendiente";
import { comprobarCodigo } from "@/lib/registro/codigoVerificacion";
import { prisma } from "@/lib/prisma";
import { SELECT_DATOS_ACADEMICOS, datosAcademicos } from "@/lib/estudiantes/datosAcademicos";

export const dynamic = "force-dynamic";

const SIN_ACCESO = "Inicia sesión para terminar de verificar tu correo.";

/**
 * POST /api/v1/auth/verify-otp — Verifica el código de 6 dígitos y devuelve JWT.
 * Misma lógica que verificarOTPAction (web) adaptada a móvil. Pide el `tokenVerificacion` que da el
 * login, no el correo (HZ-93), y el código deja de servir al quinto intento fallido (RN-CTA-04).
 */
export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const parsed = z
            .object({
                tokenVerificacion: z.string({ message: SIN_ACCESO }).min(1, SIN_ACCESO),
                otp: z.string().trim().length(6, "Código inválido"),
            })
            .safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
                { status: 400 }
            );
        }
        const { tokenVerificacion, otp } = parsed.data;

        const user = await registroDelAcceso(tokenVerificacion, "app");
        if (!user) return NextResponse.json({ error: SIN_ACCESO }, { status: 401 });

        const resultado = await comprobarCodigo(user, otp);
        if (!resultado.ok) {
            return NextResponse.json(
                { error: resultado.error, agotado: resultado.agotado ?? false },
                { status: resultado.agotado ? 429 : 400 }
            );
        }

        const token = await signSessionToken(user.id, user.sesionVersion);
        // f502330: igual que el inicio de sesión, la respuesta trae al usuario y, si es estudiante, sus datos académicos
        const cuenta = await prisma.user.findUnique({
            where: { id: user.id },
            select: {
                correo: true,
                estudiante: { select: SELECT_DATOS_ACADEMICOS },
                empresa: { select: { nombre_comercial: true } },
            },
        });
        return NextResponse.json({
            success: true,
            token,
            tokenType: "Bearer",
            expiresIn: "7d",
            rol: user.rol,
            usuario: {
                id: user.id,
                correo: cuenta?.correo ?? user.correo,
                nombre: cuenta?.estudiante
                    ? `${cuenta.estudiante.nombre} ${cuenta.estudiante.apellidoPaterno}`
                    : cuenta?.empresa?.nombre_comercial ?? null,
                estudiante: cuenta?.estudiante ? datosAcademicos(cuenta.estudiante) : null,
            },
        });
    } catch (error) {
        console.error("Error en POST /api/v1/auth/verify-otp:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
