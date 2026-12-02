import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { cuentaUtilizable } from "@/lib/auth/estadoCuenta";

// HZ-77 (KAN-48): el CV con IA es solo para estudiantes con su cuenta activa; antes lo podía llamar cualquier rol con
// sesión. Va después del interruptor (RN-GEN-02), que responde 404 sin tocar nada.

export const SOLO_ESTUDIANTES_IA = "Solo los estudiantes pueden usar el CV con IA.";

export async function estudianteParaIa(): Promise<{ usuarioId: number; estudianteId: number } | { respuesta: NextResponse }> {
    const session = await getSession();
    if (!session?.userId) return { respuesta: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
    const usuarioId = Number(session.userId);
    const usuario = await prisma.user.findUnique({
        where: { id: usuarioId },
        select: { rol: true, estadoCuenta: true, estudiante: { select: { id: true } } },
    });
    if (!usuario || usuario.rol !== "ESTUDIANTE" || !cuentaUtilizable(usuario.estadoCuenta) || !usuario.estudiante) {
        return { respuesta: NextResponse.json({ error: "SOLO_ESTUDIANTES", message: SOLO_ESTUDIANTES_IA }, { status: 403 }) };
    }
    return { usuarioId, estudianteId: usuario.estudiante.id };
}
