import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { cuentaUtilizable } from "@/lib/auth/estadoCuenta";
import { SELECT_DATOS_ACADEMICOS, datosAcademicos } from "@/lib/estudiantes/datosAcademicos";
import { marcarPerfilCompletoSiAplica } from "@/lib/syncPerfilEstudiante";
import { getMunicipios, listaEstados } from "@/lib/ubicacionesMexico";
import catalogoIdiomas from "@/lib/data/idiomas.json";
import { MAX_HABILIDADES, normalizarListaHabilidades } from "@/lib/habilidades";

export const dynamic = "force-dynamic";

// Perfil del estudiante para la app móvil (commit f502330, adaptado a develop). Como las demás rutas de `/api/v1`, pide
// Authorization: Bearer <token>, rol ESTUDIANTE y la cuenta activa (DEC-014: el estado se lee de `estadoCuenta`).

const NO_AUTORIZADO = "No autorizado o perfil no encontrado";

async function estudianteDeLaSesion(
    request: Request,
): Promise<{ respuesta: NextResponse } | { usuarioId: number; correo: string; estudianteId: number }> {
    const session = await getSession(request);
    if (!session?.userId) return { respuesta: NextResponse.json({ error: "No autorizado" }, { status: 401 }) };
    const usuario = await prisma.user.findUnique({
        where: { id: session.userId },
        select: { id: true, correo: true, rol: true, estadoCuenta: true, estudiante: { select: { id: true } } },
    });
    if (!usuario || usuario.rol !== "ESTUDIANTE" || !cuentaUtilizable(usuario.estadoCuenta) || !usuario.estudiante) {
        return { respuesta: NextResponse.json({ error: NO_AUTORIZADO }, { status: 403 }) };
    }
    return { usuarioId: usuario.id, correo: usuario.correo, estudianteId: usuario.estudiante.id };
}

/**
 * GET /api/v1/perfil — los datos académicos del estudiante (matrícula, periodo, carrera y universidad) y los de su
 * perfil. El CV no viaja: `tieneCV` dice si hay uno y se descarga con `GET /api/v1/cv`.
 */
export async function GET(request: Request): Promise<NextResponse> {
    try {
        const sesion = await estudianteDeLaSesion(request);
        if ("respuesta" in sesion) return sesion.respuesta;

        const est = await prisma.estudiante.findUnique({
            where: { id: sesion.estudianteId },
            select: {
                ...SELECT_DATOS_ACADEMICOS,
                estado: true, municipio: true, bio: true, habilidades: true, idiomas: true, reubicacion: true,
                tipos_contrato: true, perfil_completado_at: true, cvArchivoId: true,
            },
        });
        if (!est) return NextResponse.json({ error: NO_AUTORIZADO }, { status: 403 });

        return NextResponse.json({
            success: true,
            data: {
                ...datosAcademicos(est, { incluirFoto: true }),
                usuarioId: sesion.usuarioId,
                correo: sesion.correo,
                estado: est.estado,
                municipio: est.municipio,
                bio: est.bio,
                habilidades: est.habilidades,
                idiomas: est.idiomas,
                reubicacion: est.reubicacion,
                tipos_contrato: est.tipos_contrato,
                perfil_completado_at: est.perfil_completado_at,
                tieneCV: est.cvArchivoId !== null,
            },
        });
    } catch (error) {
        console.error("Error en GET /api/v1/perfil:", error instanceof Error ? error.message : error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}

// Las mismas reglas que el perfil en la web (pasos 1 y 2): biografía de hasta 500 caracteres, estado y municipio del
// catálogo y juntos, al menos una habilidad y sin repetir, e idiomas con el formato «Inglés - B2» del catálogo.
const CAMPOS = ["bio", "habilidades", "idiomas", "estado", "municipio"] as const;
const MAX_BIO = 500;

const NIVELES = catalogoIdiomas.niveles.map((nivel) => nivel.split(" - ")[0]);

type Cambios = { bio?: string; habilidades?: string[]; idiomas?: string[]; estado?: string; municipio?: string };

function esListaDeTexto(valor: unknown): valor is string[] {
    return Array.isArray(valor) && valor.every((e) => typeof e === "string");
}

/** Revisa el cuerpo y devuelve los cambios, o el primer problema dicho para el estudiante. */
function validarCambiosPerfil(cuerpo: unknown): { ok: true; cambios: Cambios } | { ok: false; error: string } {
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) return { ok: false, error: "Datos inválidos." };
    const datos = cuerpo as Record<string, unknown>;
    const ajenos = Object.keys(datos).filter((campo) => !(CAMPOS as readonly string[]).includes(campo));
    if (ajenos.length) return { ok: false, error: `Esto no se puede cambiar desde la app: ${ajenos.join(", ")}.` };
    const cambios: Cambios = {};

    if (datos.bio !== undefined) {
        if (typeof datos.bio !== "string") return { ok: false, error: "La biografía debe ser texto." };
        const bio = datos.bio.trim();
        if (bio.length > MAX_BIO) return { ok: false, error: `La biografía puede tener hasta ${MAX_BIO} caracteres.` };
        cambios.bio = bio;
    }

    if (datos.habilidades !== undefined) {
        if (!esListaDeTexto(datos.habilidades)) return { ok: false, error: "Las habilidades deben ser una lista de textos." };
        // Igual que el paso 2 del perfil en la web (DEC-089): normalizadas y sin repetidas; aquí se cuentan todas para
        // avisar si pasan del límite en lugar de cortarlas
        const habilidades = normalizarListaHabilidades(datos.habilidades, Number.MAX_SAFE_INTEGER);
        // DEC-039: sin habilidades no se puede postular, así que la app no las deja vacías
        if (habilidades.length === 0) return { ok: false, error: "Ingresa al menos una habilidad." };
        if (habilidades.length > MAX_HABILIDADES) return { ok: false, error: `Puedes guardar hasta ${MAX_HABILIDADES} habilidades.` };
        cambios.habilidades = habilidades;
    }

    if (datos.idiomas !== undefined) {
        if (!esListaDeTexto(datos.idiomas)) return { ok: false, error: "Los idiomas deben ser una lista de textos." };
        const idiomas: string[] = [];
        const vistos = new Set<string>();
        for (const crudo of datos.idiomas) {
            const [idioma, nivel, ...resto] = crudo.trim().split(" - ");
            if (resto.length || !catalogoIdiomas.lista.includes(idioma) || !NIVELES.includes(nivel)) {
                return { ok: false, error: `Idioma no válido: «${crudo}». Usa el formato «Inglés - B2».` };
            }
            if (vistos.has(idioma)) return { ok: false, error: `Ya agregaste ${idioma}.` };
            vistos.add(idioma);
            idiomas.push(`${idioma} - ${nivel}`);
        }
        cambios.idiomas = idiomas;
    }

    if (datos.estado !== undefined || datos.municipio !== undefined) {
        const { estado, municipio } = datos;
        if (typeof estado !== "string" || typeof municipio !== "string") {
            return { ok: false, error: "El estado y el municipio se cambian juntos." };
        }
        if (!listaEstados.includes(estado)) return { ok: false, error: "Estado no válido." };
        if (!getMunicipios(estado).includes(municipio)) return { ok: false, error: "El municipio no es de ese estado." };
        cambios.estado = estado;
        cambios.municipio = municipio;
    }

    return { ok: true, cambios };
}

/**
 * PATCH /api/v1/perfil — actualiza la biografía, las habilidades, los idiomas y la ubicación, con las reglas de la web.
 * Después revisa si el perfil quedó completo, como la web.
 */
export async function PATCH(request: Request): Promise<NextResponse> {
    try {
        const sesion = await estudianteDeLaSesion(request);
        if ("respuesta" in sesion) return sesion.respuesta;

        const validacion = validarCambiosPerfil(await request.json().catch(() => null));
        if (!validacion.ok) return NextResponse.json({ error: validacion.error }, { status: 400 });

        const actualizado = await prisma.estudiante.update({
            where: { id: sesion.estudianteId },
            data: validacion.cambios,
            select: { id: true, bio: true, habilidades: true, idiomas: true, municipio: true, estado: true },
        });
        await marcarPerfilCompletoSiAplica(sesion.estudianteId);

        return NextResponse.json({ success: true, data: actualizado });
    } catch (error) {
        console.error("Error en PATCH /api/v1/perfil:", error instanceof Error ? error.message : error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
