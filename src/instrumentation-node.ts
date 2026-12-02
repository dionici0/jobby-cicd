import { proveedorDeCorreo } from "@/lib/correo/proveedor";
import { verificarSecretosObligatorios } from "@/lib/env";
import { FALTA_CLAVE_CORREO } from "@/lib/mail";

// Solo para el runtime de Node: `src/instrumentation.ts` lo importa de forma dinámica para que
// process.exit no llegue al bundle edge del middleware.
//
// Lanzar desde register() no basta: con ese error, `next start` dice "Ready", registra el error y
// responde 500 a todo sin detenerse (comprobado en Next 16.1). Por eso se termina el proceso.
export function detenerSiFaltanSecretos(): void {
    try {
        verificarSecretosObligatorios();
    } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exit(1);
    }
}

// HZ-87 (KAN-29): sin clave de correo (ZeptoMail, o Resend de respaldo) Joby compila y atiende, pero en producción no sale
// ningún correo. Se avisa al arrancar para que se note en el registro del servidor; no se detiene, porque lo demás funciona.
export function avisarSiFaltaClaveDeCorreo(): void {
    if (process.env.NODE_ENV === "production" && !proveedorDeCorreo()) {
        console.error(`[correo] ${FALTA_CLAVE_CORREO}`);
    }
}
