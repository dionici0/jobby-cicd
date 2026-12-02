import { NextResponse } from "next/server";

// La tarea se da 50 s (`ejecutarTareaDiaria`). Sin Fluid Compute, el plan Hobby de Vercel corta una
// función a los 10 s salvo que la ruta pida más; 60 s es válido en todos los planes.
export const maxDuration = 60;

/**
 * Tarea diaria (RN-NOT-09). Vercel Cron la llama a las 06:00 UTC (1:00 de Chetumal, `vercel.json`)
 * con `Authorization: Bearer ${CRON_SECRET}`; cualquier otro programador puede llamarla igual.
 */
export async function GET(request: Request) {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization");

    // Regla H09: Autorización estricta de tareas cron
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
        return new NextResponse("No autorizado: Se requiere token CRON_SECRET válido.", { status: 401 });
    }

    try {
        // Se carga después de autorizar: si un módulo de la tarea no carga (p. ej. falta la clave del
        // proveedor de correo), la ruta sigue rechazando sin token y no expone el error.
        const { ejecutarTareaDiaria } = await import("@/lib/tareaDiaria/ejecutarTareaDiaria");
        const resumen = await ejecutarTareaDiaria();
        return NextResponse.json(resumen, { status: resumen.ok ? 200 : 500 });
    } catch (error: unknown) {
        console.error("[tarea-diaria] Error inesperado:", error);
        return NextResponse.json({ ok: false, error: "Error al ejecutar la tarea diaria." }, { status: 500 });
    }
}
