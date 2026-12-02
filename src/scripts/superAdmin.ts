import bcrypt from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { leerVariablesObligatorias } from "../lib/env";

// Lógica de `seed-admin.ts`, separada para poder probarla con Prisma simulado.
// Crea el primer superadmin (DEC-048). No hay correo ni contraseña por defecto (KAN-31).

export const VARIABLES_SUPERADMIN = ["ADMIN_EMAIL", "ADMIN_PASSWORD"] as const;

// No incluye la contraseña, para que el script no pueda mostrarla.
export type ResultadoSuperAdmin = { correo: string; creado: boolean };

// Si falta ADMIN_EMAIL o ADMIN_PASSWORD, lanza antes de consultar la base: no crea nada.
export async function crearSuperAdminDesdeEntorno(
    prisma: Pick<PrismaClient, "user">,
    entorno: Record<string, string | undefined> = process.env,
): Promise<ResultadoSuperAdmin> {
    const { ADMIN_EMAIL, ADMIN_PASSWORD: password } = leerVariablesObligatorias(
        VARIABLES_SUPERADMIN,
        entorno,
    );
    // HZ-111 (KAN-47): igual que el login (`normalizarCorreo`); aquí no hay alias `@/` para importarlo
    const correo = ADMIN_EMAIL.trim().toLowerCase();

    const existente = await prisma.user.findUnique({ where: { correo } });
    if (existente) return { correo, creado: false };

    const password_hash = await bcrypt.hash(password, 10);

    // Sin datos personales, para forzar el flujo de completar perfil.
    await prisma.user.create({
        data: {
            correo,
            password_hash,
            rol: "ADMIN",
            // El primer superadmin ya tiene contraseña: nace activo y verificado (DEC-014). Los demás admins se crean
            // desde «Personal y Config» y se verifican al crear su contraseña (RN-ADM-02, KAN-47)
            estadoCuenta: "ACTIVA",
            verifiedAt: new Date(),
            admin: {
                create: {
                    nombre: "",
                    apellidoPaterno: "",
                    esSuperAdmin: true,
                },
            },
        },
    });
    return { correo, creado: true };
}
