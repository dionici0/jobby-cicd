import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_REGISTRO_PENDIENTE, destinoTrasLimpiarCookie } from "@/lib/registro/registroPendiente";

export const dynamic = "force-dynamic";

/**
 * GET /verificar-correo/limpiar?desde=/ruta — HZ-14. La cookie `registro_pendiente` apunta a un correo
 * que no existe o ya está verificado: se borra en la misma respuesta que regresa a la página de
 * origen (`/`, `/login` o `/registro`), así el middleware ya no la manda a verificar.
 */
export function GET(request: NextRequest) {
    const destino = destinoTrasLimpiarCookie(request.nextUrl.searchParams.get("desde"), request.url);
    const respuesta = NextResponse.redirect(new URL(destino, request.url));
    respuesta.cookies.delete({ name: COOKIE_REGISTRO_PENDIENTE, path: "/" });
    return respuesta;
}
