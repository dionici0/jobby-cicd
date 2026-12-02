import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { COOKIE_REGISTRO_PENDIENTE, RUTAS_CON_REGISTRO_PENDIENTE } from "@/lib/registro/registroPendiente"

// Mientras este navegador tiene un registro pendiente, `/`, `/login` y `/registro` llevan a la pantalla
// del código. La cookie va firmada y la revisa la página, no el middleware (corre en Edge). Un
// `?email=` ya no pone la cookie (HZ-95): solo la ponen el registro, el login con la contraseña correcta
// y el botón del correo.
export function middleware(request: NextRequest) {
  const registroPendiente = request.cookies.get(COOKIE_REGISTRO_PENDIENTE)?.value
  const { pathname } = request.nextUrl

  if (registroPendiente && (RUTAS_CON_REGISTRO_PENDIENTE as readonly string[]).includes(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = "/verificar-correo"
    // Se conserva la consulta (p. ej. `redirect`), sin el correo
    url.searchParams.delete("email")
    // HZ-14: si el registro ya no aplica, /verificar-correo/limpiar borra la cookie y regresa aquí
    url.searchParams.set("desde", `${pathname}${request.nextUrl.search}`)
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

// Configuración para ejecutar el middleware en las rutas clave
export const config = {
  matcher: ["/", "/login", "/registro"],
}
