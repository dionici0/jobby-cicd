import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { uploadCVAction } from "@/actions/cv";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/cv/subir — Sube un PDF como CV del estudiante (móvil).
 * Acepta multipart FormData (campo `cv`: File PDF ≤4MB) o JSON { pdfBase64, nombre? }. En Vercel la petición completa
 * no puede pasar de 4.5 MB (HZ-113): en base64 el PDF crece un tercio, así que por JSON cabe uno de unos 3.3 MB.
 * Delega en uploadCVAction (misma validación de PDF seguro que la web).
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
            const cv = incoming.get("cv");
            if (!(cv instanceof File) || cv.size === 0) {
                return NextResponse.json({ error: "Debes enviar el PDF en el campo `cv`." }, { status: 400 });
            }
            formData.set("cv", cv);
        } else {
            const body = await request.json().catch(() => null);
            const pdfBase64 = body?.pdfBase64 as string | undefined;
            if (!pdfBase64) {
                return NextResponse.json(
                    { error: "Debes enviar pdfBase64 o usar multipart con el campo `cv`." },
                    { status: 400 }
                );
            }
            const clean = pdfBase64.includes(",") ? pdfBase64.split(",").pop()! : pdfBase64;
            let buffer: Buffer;
            try {
                buffer = Buffer.from(clean, "base64");
            } catch {
                return NextResponse.json({ error: "pdfBase64 no es base64 válido." }, { status: 400 });
            }
            const file = new File([new Uint8Array(buffer)], (body?.nombre as string) || "cv.pdf", {
                type: "application/pdf",
            });
            formData.set("cv", file);
        }

        const resultado = await uploadCVAction(formData);

        if ("success" in resultado && resultado.success) {
            return NextResponse.json(resultado, { status: 201 });
        }
        return NextResponse.json(resultado, { status: 400 });
    } catch (error) {
        console.error("Error en POST /api/v1/cv/subir:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
