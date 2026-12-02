import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { ACTOR_ADMIN, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { ACCION_CSF_DESCARGADA } from "@/lib/empresas/accionesBitacora";

export const dynamic = "force-dynamic";

type ArchivoConstancia = { archivo: string | null; huella: string | null };

/** DEC-092: la última validada, que se conserva mientras exista la cuenta. */
async function constanciaValidada(empresaId: number): Promise<ArchivoConstancia> {
    const documento = await prisma.documentoVerificacionEmpresa.findUnique({
        where: { empresaId }, select: { validadaBase64: true, validadaSha256: true },
    });
    return { archivo: documento?.validadaBase64 ?? null, huella: documento?.validadaSha256 ?? null };
}

/** La que espera revisión, solo con el expediente en revisión. */
async function constanciaEnRevision(empresaId: number): Promise<ArchivoConstancia> {
    const documento = await prisma.documentoVerificacionEmpresa.findUnique({
        where: { empresaId },
        select: { archivoBase64: true, resultado: true, empresa: { select: { estatus_verificacion: true } } },
    });
    const enRevision = documento?.resultado === "PENDIENTE" && documento.empresa.estatus_verificacion === "PENDIENTE";
    return { archivo: enRevision ? documento.archivoBase64 : null, huella: null };
}

/**
 * Sin parámetro, la constancia que espera revisión (solo con el expediente en revisión). Con `?version=validada`, la
 * última validada, que se conserva mientras exista la cuenta (DEC-092).
 */
export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> },
) {
    const session = await getSession();
    if (!session) {
        return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { rol: true, admin: { select: { id: true, esSuperAdmin: true } } },
    });
    if (!usuario || usuario.rol !== "ADMIN" || !usuario.admin) {
        return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }
    if (!puedeAcceder({ rol: usuario.rol, esSuperAdmin: usuario.admin.esSuperAdmin }, "admin.empresas.csf.descargar")) {
        return NextResponse.json({ error: "No autorizado" }, { status: 403 });
    }

    const { id } = await context.params;
    const empresaId = Number(id);
    if (!Number.isSafeInteger(empresaId) || empresaId < 1) {
        return NextResponse.json({ error: "Empresa no encontrada" }, { status: 404 });
    }

    const validada = request.nextUrl.searchParams.get("version") === "validada";
    // Solo el archivo que se pide; de la validada, también su huella para el registro de la descarga
    const { archivo, huella } = validada ? await constanciaValidada(empresaId) : await constanciaEnRevision(empresaId);
    if (!archivo) {
        return NextResponse.json({ error: "La constancia no está disponible" }, { status: 404 });
    }

    // RN-EMP-12 (DEC-021, DEC-050): cada descarga queda registrada antes de entregar el archivo; sin el registro,
    // no se entrega
    try {
        await registrarEnBitacora(prisma, {
            actor: { tipo: ACTOR_ADMIN, adminId: usuario.admin.id }, accion: ACCION_CSF_DESCARGADA,
            objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresaId,
            ...(validada ? { despues: { version: "validada", sha256: huella } } : {}),
        });
    } catch (error) {
        console.error("No se pudo registrar la descarga de la constancia fiscal:", error);
        return NextResponse.json({ error: "No se pudo registrar la descarga. Intenta de nuevo." }, { status: 500 });
    }

    const pdf = new Uint8Array(Buffer.from(archivo, "base64"));

    return new NextResponse(pdf, {
        headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="constancia-fiscal-${empresaId}${validada ? "-validada" : ""}.pdf"`,
            "Cache-Control": "private, no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "sandbox",
        },
    });
}
