import { NextResponse, type NextRequest } from "next/server";
import { EstadoCuenta, RolUsuario } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decodeId } from "@/lib/hash";
import { getSession } from "@/lib/session";
import { SELECT_VISIBILIDAD_EMPRESA, empresaVisible } from "@/lib/cuentas/visibilidad";
import { huellaImagen, imagenGuardada, imagenPedida, leerImagenGuardada } from "@/lib/imagenes/imagenesEmpresa";

// HZ-133: sirve el logo, el banner o una foto de la empresa, con la misma regla que su perfil público (RN-EMP-14,
// RN-GEN-05): cualquiera si la empresa se muestra; si no, solo ella misma o un admin activo.

// La dirección cambia con la imagen (`?v=`): el navegador la guarda un día y la CDN una hora, así una empresa que deja
// de mostrarse sale de la CDN pronto
const CACHE_PUBLICA = "public, max-age=86400, s-maxage=3600";
const CACHE_PRIVADA = "private, max-age=3600";
// Una dirección vieja (otra huella) recibe la imagen actual sin guardarla: no queda en caché con la huella que no es
const SIN_CACHE = "no-store";
// Los ids de la base son enteros de 32 bits; `decodeId` puede devolver números más grandes
const MAXIMO_ID = 2_147_483_647;

function noEncontrada() {
    // Sin caché: una empresa que se aprueba después debe poder mostrar su logo en la misma dirección
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": SIN_CACHE } });
}

async function laVeSinPublicar(usuarioIdEmpresa: number): Promise<boolean> {
    const session = await getSession();
    if (!session) return false;
    if (session.userId === usuarioIdEmpresa) return true;
    const visitante = await prisma.user.findUnique({ where: { id: session.userId }, select: { rol: true, estadoCuenta: true } });
    return visitante?.rol === RolUsuario.ADMIN && visitante.estadoCuenta === EstadoCuenta.ACTIVA;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string; imagen: string }> }) {
    const { id, imagen } = await params;
    const empresaId = decodeId(id);
    const pedida = imagenPedida(imagen);
    if (!empresaId || empresaId > MAXIMO_ID || !pedida) return noEncontrada();

    // Solo la columna pedida: el logo no arrastra el banner ni las fotos
    const empresa = await prisma.empresa.findUnique({
        where: { id: empresaId },
        select: {
            usuarioId: true,
            logo_url: pedida.columna === "logo_url",
            banner_url: pedida.columna === "banner_url",
            fotos_empresa: pedida.columna === "fotos_empresa",
            ...SELECT_VISIBILIDAD_EMPRESA,
        },
    });
    if (!empresa) return noEncontrada();

    const publica = empresaVisible(empresa);
    if (!publica && !(await laVeSinPublicar(empresa.usuarioId))) return noEncontrada();

    const valor = imagenGuardada(empresa, pedida);
    const guardada = leerImagenGuardada(valor);
    if (!valor || !guardada) return noEncontrada();

    const vigente = request.nextUrl.searchParams.get("v") === huellaImagen(valor);
    return new NextResponse(new Uint8Array(guardada.bytes), {
        headers: {
            "Content-Type": guardada.tipo,
            "Content-Length": String(guardada.bytes.length),
            "Cache-Control": !vigente ? SIN_CACHE : publica ? CACHE_PUBLICA : CACHE_PRIVADA,
            "X-Content-Type-Options": "nosniff",
        },
    });
}
