import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { postularVacanteAction } from "@/actions/postulaciones";
import { SELECT_EMPRESA_HISTORIAL, empresaEnHistorialParaApp } from "@/lib/cuentas/empresaEnHistorial";
import { CAMPO_ACEPTA_TRAMITES_ESTADIA } from "@/lib/avisoEstadia";
import { avisoEmpresaDePostulacion } from "@/lib/postulaciones/misPostulaciones";

export const dynamic = "force-dynamic";

const postularSchema = z.object({
    vacanteId: z.number().int().positive("Identificador de vacante inválido"),
    opcionCV: z.enum(["perfil", "nuevo"]).default("perfil"),
    // PDF en base64 (sin prefijo data:) cuando opcionCV === "nuevo" y no se usa multipart.
    cvBase64: z.string().optional(),
    cvNombre: z.string().optional(),
    // RN-POS-16: en una vacante de estadía, la confirmación de los trámites en Vinculación.
    aceptaTramitesEstadia: z.boolean({ error: "aceptaTramitesEstadia debe ser true o false." }).optional(),
});

/**
 * GET /api/v1/postulaciones — Mis postulaciones del estudiante (móvil).
 * Requiere: Authorization: Bearer <token>, rol ESTUDIANTE. `avisoEmpresa` es el aviso neutro de RN-EMP-17 cuando la
 * empresa está en correcciones, en revisión o suspendida; si no, null.
 */
export async function GET(request: Request) {
    try {
        const session = await getSession(request);
        if (!session?.userId) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const usuario = await prisma.user.findUnique({
            where: { id: session.userId },
            select: {
                id: true,
                rol: true,
                estadoCuenta: true,
                estudiante: { select: { id: true } },
            },
        });

        if (!usuario || usuario.estadoCuenta !== "ACTIVA" || usuario.rol !== "ESTUDIANTE" || !usuario.estudiante) {
            return NextResponse.json({ error: "No autorizado" }, { status: 403 });
        }

        const postulaciones = await prisma.postulacion.findMany({
            where: { estudianteId: usuario.estudiante.id },
            orderBy: { createdAt: "desc" },
            include: {
                vacante: {
                    select: {
                        id: true,
                        titulo: true,
                        modalidad: true,
                        tipo_contrato: true,
                        estado: true,
                        municipio: true,
                        sueldo_min: true,
                        sueldo_max: true,
                        fecha_limite: true,
                        estatus: true,
                        empresa: { select: SELECT_EMPRESA_HISTORIAL },
                    },
                },
            },
        });

        return NextResponse.json({
            success: true,
            data: postulaciones.map((p) => ({
                id: p.id,
                estatus: p.estatus,
                editableHasta: p.editableHasta.toISOString(),
                createdAt: p.createdAt.toISOString(),
                // RN-EMP-17 (DEC-064): el mismo aviso neutro que en la web, o null
                avisoEmpresa: p.vacante ? avisoEmpresaDePostulacion(p.estatus, p.vacante.empresa) : null,
                vacante: p.vacante
                    ? {
                        id: p.vacante.id,
                        titulo: p.vacante.titulo,
                        modalidad: p.vacante.modalidad,
                        tipo_contrato: p.vacante.tipo_contrato,
                        estado: p.vacante.estado,
                        municipio: p.vacante.municipio,
                        sueldo_min: p.vacante.sueldo_min,
                        sueldo_max: p.vacante.sueldo_max,
                        fecha_limite: p.vacante.fecha_limite?.toISOString() ?? null,
                        estatus: p.vacante.estatus,
                        empresa: empresaEnHistorialParaApp(p.vacante.empresa),
                    }
                    : null,
            })),
        });
    } catch (error) {
        console.error("Error en GET /api/v1/postulaciones:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}

/**
 * POST /api/v1/postulaciones — Postularse a una vacante (móvil).
 * Acepta JSON { vacanteId, opcionCV, cvBase64? } o multipart FormData
 * (vacanteId, opcionCV, nuevo_cv: File, aceptaTramitesEstadia: "true"). Delega en postularVacanteAction,
 * por lo que aplican las mismas reglas web: los requisitos del perfil (RN-POS-02), la casilla de los
 * trámites en una estadía (RN-POS-16), vacante visible y gracia de edición de 5 minutos.
 */
export async function POST(request: Request) {
    try {
        const session = await getSession(request);
        if (!session?.userId) {
            return NextResponse.json({ error: "No autorizado" }, { status: 401 });
        }

        const contentType = request.headers.get("content-type") ?? "";
        const formData = new FormData();

        if (contentType.includes("multipart/form-data")) {
            const incoming = await request.formData();
            const vacanteId = incoming.get("vacanteId");
            const opcionCV = incoming.get("opcionCV");
            const nuevoCv = incoming.get("nuevo_cv");
            const aceptaTramites = incoming.get(CAMPO_ACEPTA_TRAMITES_ESTADIA);
            if (vacanteId !== null) formData.set("vacanteId", String(vacanteId));
            if (opcionCV !== null) formData.set("opcionCV", String(opcionCV));
            // "true" o "on" (lo que manda una casilla de formulario)
            if (aceptaTramites === "true" || aceptaTramites === "on") formData.set(CAMPO_ACEPTA_TRAMITES_ESTADIA, "true");
            if (nuevoCv instanceof File && nuevoCv.size > 0) formData.set("nuevo_cv", nuevoCv);
        } else {
            const body = await request.json().catch(() => null);
            const parsed = postularSchema.safeParse(body);
            if (!parsed.success) {
                return NextResponse.json(
                    { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
                    { status: 400 }
                );
            }
            const { vacanteId, opcionCV, cvBase64, cvNombre, aceptaTramitesEstadia } = parsed.data;
            formData.set("vacanteId", String(vacanteId));
            formData.set("opcionCV", opcionCV);
            if (aceptaTramitesEstadia) formData.set(CAMPO_ACEPTA_TRAMITES_ESTADIA, "true");

            if (opcionCV === "nuevo") {
                if (!cvBase64) {
                    return NextResponse.json(
                        { error: "Debes enviar el PDF en base64 (cvBase64) o usar multipart con nuevo_cv." },
                        { status: 400 }
                    );
                }
                const cleanBase64 = cvBase64.includes(",") ? cvBase64.split(",").pop()! : cvBase64;
                let buffer: Buffer;
                try {
                    buffer = Buffer.from(cleanBase64, "base64");
                } catch {
                    return NextResponse.json({ error: "cvBase64 no es base64 válido." }, { status: 400 });
                }
                if (buffer.length < 4 || buffer.toString("ascii", 0, 4) !== "%PDF") {
                    return NextResponse.json({ error: "El archivo proporcionado no es un PDF válido." }, { status: 400 });
                }
                const file = new File([new Uint8Array(buffer)], cvNombre || "cv.pdf", {
                    type: "application/pdf",
                });
                formData.set("nuevo_cv", file);
            }
        }

        // Delega en la acción web: mismas validaciones y transacciones.
        const resultado = await postularVacanteAction(formData);

        if ("success" in resultado && resultado.success) {
            return NextResponse.json(resultado, { status: 201 });
        }
        return NextResponse.json(resultado, { status: 400 });
    } catch (error) {
        console.error("Error en POST /api/v1/postulaciones:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
