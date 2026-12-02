/**
 * Layout para rutas PROTEGIDAS de la app móvil.
 *
 * Gate por rol: solo usuarios con rol ESTUDIANTE pueden acceder.
 * - Sin sesión → redirige a /m/login
 * - Sesión con rol distinto (EMPRESA, ADMIN) → redirige a /m/login
 *
 * Aplica el shell móvil (header de página + bottom nav).
 *
 * Cuando se conecte Capacitor, este layout también activará la biometría
 * con SecureStorage para rehidratar la sesión si fue cerrada por background.
 */
import { redirect } from "next/navigation";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { MobileShell } from "@/components/mobile/MobileShell";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { estaEncendido } from "@/lib/interruptores";

export default async function MobileProtectedLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const usuario = await getUsuarioAutenticado({
        rolesPermitidos: ["ESTUDIANTE"],
    });

    if (!usuario) {
        redirect("/m/login");
    }

    return (
        <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
        >
            <MobileShell funciones={{ chat: estaEncendido("chat"), comunidad: estaEncendido("comunidad") }}>{children}</MobileShell>
        </ThemeProvider>
    );
}
