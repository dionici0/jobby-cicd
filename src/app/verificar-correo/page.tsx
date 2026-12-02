import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import OTPClient from "./OTPClient"
import { obtenerRegistroPendiente } from "@/lib/registro/accesoPendiente"
import { reenviosAgotados, segundosParaReenviar } from "@/lib/registro/codigoVerificacion"
import { COOKIE_REGISTRO_PENDIENTE, LOGIN_PARA_VERIFICAR } from "@/lib/registro/registroPendiente"
import { esRutaInterna } from "@/lib/rutaInterna"

interface PageProps {
    searchParams: Promise<{
        redirect?: string
        status?: string
        desde?: string
    }>
}

export default async function VerificarCorreoPage({ searchParams }: PageProps) {
    const params = await searchParams;

    // HZ-93/HZ-95: el correo sale del acceso al registro (cookie firmada o sesión), nunca de `?email=`
    const user = await obtenerRegistroPendiente();

    // Sin acceso, o el registro ya no aplica (no existe o ya se verificó). HZ-14: una página no puede
    // borrar cookies; el Route Handler borra `registro_pendiente` y regresa a la página de origen, para
    // que el middleware no vuelva a mandar aquí. Sin cookie ni página de origen, se pide iniciar sesión.
    if (!user) {
        const habiaCookie = (await cookies()).has(COOKIE_REGISTRO_PENDIENTE)
        const desde = params.desde ?? (habiaCookie ? undefined : LOGIN_PARA_VERIFICAR)
        redirect(`/verificar-correo/limpiar${desde ? `?desde=${encodeURIComponent(desde)}` : ""}`)
    }

    // Consultar el cooldown restante real en la base de datos. Tras el cuarto reenvío son 24 horas (DEC-078)
    const segundos = segundosParaReenviar(user);

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
            <OTPClient
                email={user.correo}
                // RN-CTA-09: solo rutas internas
                redirect={esRutaInterna(params.redirect) ? params.redirect : undefined}
                initialCooldown={segundos}
                isInitiallyBlocked={segundos > 0 && reenviosAgotados(user.intentos_reenvio)}
                status={params.status}
            />
        </div>
    )
}
