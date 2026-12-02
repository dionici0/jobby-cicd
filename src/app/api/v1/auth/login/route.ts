import { NextResponse } from "next/server";
import { z } from "zod";
import { signSessionToken } from "@/lib/session";
import { comprobarCredenciales } from "@/lib/auth/credenciales";
import { ipDeEncabezados } from "@/lib/auth/conexion";
import { firmarAcceso } from "@/lib/registro/accesoPendiente";
import { AVISO_ADMIN_SIN_CONTRASENA, AVISO_CUENTA_DESACTIVADA } from "@/lib/auth/estadoCuenta";
import { prisma } from "@/lib/prisma";
import { SELECT_DATOS_ACADEMICOS, datosAcademicos } from "@/lib/estudiantes/datosAcademicos";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
    // HZ-10: el correo se busca sin espacios y en minúsculas, igual que en la web
    email: z.string().trim().toLowerCase().email("Correo inválido"),
    password: z.string().min(1, "La contraseña es obligatoria"),
    // RN-CTA-08: un tipo de acceso desconocido se rechaza (HZ-84)
    tipo: z.enum(["estudiante", "empresa", "admin"], { message: "Acceso no válido." }).default("estudiante"),
});

const ROL_DEL_ACCESO = { estudiante: "ESTUDIANTE", empresa: "EMPRESA", admin: "ADMIN" } as const;
// DEC-075: estos avisos solo salen con la contraseña correcta
const AVISO_ACCESO_EQUIVOCADO = {
    admin: "Este correo no tiene permisos de administrador.",
    empresa: "Este correo no está registrado como empresa. ¿Intentaste iniciar sesión como estudiante?",
    estudiante: "Este correo no está registrado como estudiante. ¿Intentaste iniciar sesión como empresa?",
} as const;

/**
 * POST /api/v1/auth/login — Inicio de sesión para app móvil.
 * Misma lógica que loginAction (web), con el mismo límite de intentos (RN-CTA-18), pero devuelve JWT
 * Bearer en JSON en lugar de setear cookie httpOnly. Una cuenta sin verificar recibe
 * `tokenVerificacion`, que piden `verify-otp` y `verify-otp/reenviar` en vez del correo (HZ-93).
 */
export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => null);
        const parsed = loginSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json(
                { error: parsed.error.issues[0]?.message ?? "Datos inválidos" },
                { status: 400 }
            );
        }
        const { email, password, tipo } = parsed.data;

        const credenciales = await comprobarCredenciales(email, password, ipDeEncabezados(request.headers));
        if (!credenciales.ok) {
            return NextResponse.json(
                { error: credenciales.error },
                { status: credenciales.motivo === "bloqueo" ? 429 : 401 }
            );
        }
        const user = credenciales.usuario;

        // RN-CTA-10/RN-CTA-11: igual que en la web, una cuenta desactivada no entra
        if (user.estadoCuenta === "DESACTIVADA") {
            return NextResponse.json({ error: AVISO_CUENTA_DESACTIVADA, desactivada: true }, { status: 403 });
        }

        if (user.rol !== ROL_DEL_ACCESO[tipo]) {
            return NextResponse.json({ error: AVISO_ACCESO_EQUIVOCADO[tipo] }, { status: 403 });
        }

        // RN-ADM-02 (DEC-048): igual que en la web, un admin entra hasta que crea su contraseña con el enlace
        if (user.rol === "ADMIN" && user.estadoCuenta === "PENDIENTE") {
            return NextResponse.json({ error: AVISO_ADMIN_SIN_CONTRASENA }, { status: 403 });
        }

        if (user.estadoCuenta === "BAJA_SOLICITADA") {
            const scheduledDate = user.scheduledDeletionAt
                ? new Date(user.scheduledDeletionAt)
                : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
            return NextResponse.json(
                {
                    error: "Cuenta suspendida",
                    suspended: true,
                    email: user.correo,
                    scheduledDeletionAt: scheduledDate.toISOString(),
                },
                { status: 403 }
            );
        }

        // Cuenta sin verificar: la app debe llevar al flujo OTP (verify-otp). El código y la espera de
        // reenvío no se tocan (RN-CTA-04, HZ-06).
        if ((user.rol === "ESTUDIANTE" || user.rol === "EMPRESA") && user.estadoCuenta === "PENDIENTE") {
            return NextResponse.json(
                {
                    error: "Cuenta sin verificar",
                    requiereVerificacion: true,
                    email: user.correo,
                    tokenVerificacion: await firmarAcceso(user, "app"),
                },
                { status: 403 }
            );
        }

        const token = await signSessionToken(user.id, user.sesionVersion);
        // f502330: la app recibe los datos académicos del estudiante al entrar, sin pedir el perfil aparte
        const academico = user.estudiante
            ? await prisma.estudiante.findUnique({ where: { id: user.estudiante.id }, select: SELECT_DATOS_ACADEMICOS })
            : null;

        return NextResponse.json({
            success: true,
            token,
            tokenType: "Bearer",
            expiresIn: "7d",
            rol: user.rol,
            usuario: {
                id: user.id,
                correo: user.correo,
                nombre:
                    user.estudiante
                        ? `${user.estudiante.nombre} ${user.estudiante.apellidoPaterno}`
                        : user.empresa?.nombre_comercial ?? null,
                estudiante: academico ? datosAcademicos(academico) : null,
            },
        });
    } catch (error) {
        console.error("Error en POST /api/v1/auth/login:", error);
        return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
}
