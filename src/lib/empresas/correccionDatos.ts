import { EstadoCuenta, RolUsuario, type EstatusEmpresa } from "@prisma/client";
import { z } from "zod";
import { ErrorProcesoSeleccion, bloquearCuentaActor, ejecutarTransaccionSeleccion } from "@/lib/postulaciones/transaccion";
import { ACTOR_ADMIN, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { puedeAcceder } from "@/lib/permisosAdmin";
import { getMunicipios } from "@/lib/ubicacionesMexico";
import { avisarEnCampana } from "@/lib/notificaciones/avisos";
import { enviarCorreosAlMomento } from "@/lib/notificaciones/envioAlMomento";
import { MAX_CARACTERES_MOTIVO_CAMBIO } from "./cuentaLimites";
import { ACCION_DATOS_EMPRESA_CORREGIDOS } from "./accionesBitacora";
import { CAMPOS_CORRECCION, ESTADOS_CORRECCION_ADMIN, type CampoCorreccion } from "./correccionDatosCampos";

// DEC-092 (PM, 2026-11-29): para algo chico, como un municipio mal puesto o el cargo del contacto, el admin corrige
// directo la ubicación y el contacto, con un motivo, sin pausar las vacantes. Queda en la bitácora y la empresa recibe
// un aviso. El RFC y la razón social siguen por «Solicitar nuevos cambios» con constancia nueva. Textos provisionales.

export { CAMPOS_CORRECCION, ESTADOS_CORRECCION_ADMIN };

const correccionSchema = z.object({
    estado: z.string({ error: "Elige el estado." }).trim().min(1, "Elige el estado."),
    municipio: z.string({ error: "Elige el municipio." }).trim().min(1, "Elige el municipio."),
    nombre: z.string().trim().min(2, "Escribe el nombre del contacto.").max(100),
    apellidoPaterno: z.string().trim().min(2, "Escribe el apellido paterno del contacto.").max(100),
    apellidoMaterno: z.string().trim().max(100).optional().default(""),
    cargo_contacto: z.string().trim().min(2, "Escribe el cargo del contacto.").max(150),
    telefono_contacto: z.string().trim().regex(/^(\d{10})?$/, "El teléfono debe tener 10 dígitos.").optional().default(""),
    motivo: z.string({ error: "Escribe el motivo del cambio." }).trim().min(1, "Escribe el motivo del cambio.")
        .max(MAX_CARACTERES_MOTIVO_CAMBIO, `El motivo no puede pasar de ${MAX_CARACTERES_MOTIVO_CAMBIO} caracteres.`),
    /** Si cambia la persona de contacto, el admin confirmó con la empresa por otro medio (como al cambiar el correo). */
    confirmado: z.boolean().optional().default(false),
    /** Cuándo se actualizó la empresa en la ficha que vio el admin: si cambió después, no se pisa (revisión del lote 6). */
    vistaAt: z.string({ error: "Recarga la página e intenta de nuevo." }).min(1, "Recarga la página e intenta de nuevo."),
}).refine((datos) => getMunicipios(datos.estado).includes(datos.municipio), {
    message: "Elige un municipio de ese estado.", path: ["municipio"],
});

type DatosCorregibles = Record<CampoCorreccion, string | null>;

/** Sin espacios de más. */
export function limpiarTexto(texto: string): string {
    return texto.trim().replace(/\s+/g, " ");
}

/**
 * Lo que queda guardado: lo que escribió el admin, sin espacios de más, y lo vacío como `null`. Sin cambiar mayúsculas:
 * así puede corregir «Gerente De Rh» a «Gerente de RH».
 */
function normalizar(datos: z.infer<typeof correccionSchema>): DatosCorregibles {
    return {
        estado: datos.estado,
        municipio: datos.municipio,
        nombre: limpiarTexto(datos.nombre),
        apellidoPaterno: limpiarTexto(datos.apellidoPaterno),
        apellidoMaterno: limpiarTexto(datos.apellidoMaterno) || null,
        cargo_contacto: limpiarTexto(datos.cargo_contacto),
        telefono_contacto: datos.telefono_contacto || null,
    };
}

const CAMPOS_PERSONA: CampoCorreccion[] = ["nombre", "apellidoPaterno", "apellidoMaterno"];

export function avisoCorreccionDatos(cambios: { campo: CampoCorreccion; valor: string | null }[], motivo: string) {
    const lineas = cambios.map(({ campo, valor }) => `• ${CAMPOS_CORRECCION[campo]}: «${valor ?? "sin dato"}»`).join("\n");
    return {
        asunto: "Corregimos datos de tu empresa - Joby",
        titulo: "Corregimos datos de tu empresa",
        mensaje: `La escuela corrigió estos datos de tu empresa en Joby:\n\n${lineas}\n\nMotivo: «${motivo}»\n\nSi tienes dudas, comunícate con Vinculación de la UT Chetumal.`,
    };
}

export function mensajeEstadoNoCorregible(estatus: EstatusEmpresa): string {
    if (estatus === "SIN_ENVIAR" || estatus === "REQUIERE_CAMBIOS") return "Mientras no envía su solicitud, la empresa corrige estos datos ella misma.";
    if (estatus === "RECHAZADA") return "Primero reabre su solicitud: después la empresa corrige sus datos.";
    return "En este estado no se corrigen estos datos.";
}

export async function corregirDatosEmpresa(adminUsuarioId: number, empresaId: number, entrada: unknown, ahora = new Date()) {
    const datos = correccionSchema.safeParse(entrada);
    if (!datos.success) throw new ErrorProcesoSeleccion(datos.error.issues[0]?.message ?? "Revisa los datos.");
    const nuevos = normalizar(datos.data);
    const { motivo, confirmado, vistaAt } = datos.data;

    return ejecutarTransaccionSeleccion(async (tx) => {
        const admin = await bloquearCuentaActor(tx, { usuarioId: adminUsuarioId, rol: RolUsuario.ADMIN, exigirVerificado: false });
        if (!admin.admin || !puedeAcceder({ rol: admin.rol, esSuperAdmin: admin.admin.esSuperAdmin }, "admin.empresas.datos.corregir")) {
            throw new ErrorProcesoSeleccion("No tienes permisos para esta acción administrativa.");
        }
        // La cuenta de la empresa antes que su Empresa: el aviso de la campana apunta a su cuenta (revisión de KAN-43)
        const ruta = await tx.empresa.findUnique({ where: { id: empresaId }, select: { usuarioId: true } });
        if (!ruta) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ruta.usuarioId} FOR SHARE`;
        await tx.$queryRaw`SELECT id FROM "Empresa" WHERE id = ${empresaId} FOR UPDATE`;
        const empresa = await tx.empresa.findUnique({
            where: { id: empresaId },
            select: {
                id: true, usuarioId: true, updatedAt: true, estatus_verificacion: true,
                estado: true, municipio: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true,
                cargo_contacto: true, telefono_contacto: true,
                usuario: { select: { correo: true, estadoCuenta: true } },
            },
        });
        if (!empresa) throw new ErrorProcesoSeleccion("Empresa no encontrada.");
        // Otro admin o la empresa la cambiaron después de abrir la ficha: no se pisa con datos viejos
        if (empresa.updatedAt.toISOString() !== vistaAt) {
            throw new ErrorProcesoSeleccion("La empresa cambió desde que abriste la ficha. Recarga la página e intenta de nuevo.");
        }
        if (!ESTADOS_CORRECCION_ADMIN.includes(empresa.estatus_verificacion)) {
            throw new ErrorProcesoSeleccion(mensajeEstadoNoCorregible(empresa.estatus_verificacion));
        }

        const campos = Object.keys(CAMPOS_CORRECCION) as CampoCorreccion[];
        const cambiados = campos.filter((campo) => (empresa[campo] ?? null) !== nuevos[campo]);
        if (cambiados.length === 0) throw new ErrorProcesoSeleccion("No cambiaste ningún dato.");
        const cambiaPersona = cambiados.some((campo) => CAMPOS_PERSONA.includes(campo));
        if (cambiaPersona && !confirmado) {
            throw new ErrorProcesoSeleccion("Cambia la persona de contacto: confirma que lo hablaste con la empresa por otro medio.");
        }

        const cambios = Object.fromEntries(cambiados.map((campo) => [campo, nuevos[campo]]));
        const { count } = await tx.empresa.updateMany({
            where: { id: empresaId, updatedAt: empresa.updatedAt },
            // La autorización para gestionar vacantes la dio la persona anterior: la confirmó el admin con la empresa
            data: { ...cambios, ...(cambiaPersona ? { contactoAutorizado: true, contactoAutorizadoAt: ahora } : {}) },
        });
        if (count !== 1) throw new ErrorProcesoSeleccion("La empresa cambió. Recarga la página e intenta de nuevo.");

        const registro = await registrarEnBitacora(tx, {
            actor: { tipo: ACTOR_ADMIN, adminId: admin.admin.id }, accion: ACCION_DATOS_EMPRESA_CORREGIDOS,
            objetivoTipo: OBJETIVO_EMPRESA, objetivoId: empresaId, motivo,
            antes: Object.fromEntries(cambiados.map((campo) => [campo, empresa[campo] ?? null])),
            despues: { ...cambios, ...(cambiaPersona ? { contactoConfirmadoPorAdmin: true } : {}) },
        });
        // RN-NOT-03: los cambios de su cuenta le llegan por correo, desde la cola, y a su campana (DEC-053). Una cuenta
        // desactivada no recibe avisos
        const avisada = empresa.usuario.estadoCuenta === EstadoCuenta.ACTIVA;
        if (avisada) {
            const aviso = avisoCorreccionDatos(cambiados.map((campo) => ({ campo, valor: nuevos[campo] })), motivo);
            await tx.outboxEvento.create({
                data: {
                    ...aviso,
                    tipo: "ESTATUS_EMPRESA", postulacionId: null, destinatarioEmail: empresa.usuario.correo, tipoColor: "INFO",
                    claveDeduplicacion: `datos-corregidos:${registro.id}`, notBefore: ahora, estado: "PENDIENTE",
                },
            });
            enviarCorreosAlMomento();
            await avisarEnCampana(tx, { usuarioId: empresa.usuarioId, titulo: aviso.titulo, mensaje: aviso.mensaje, enlace: "/empresa/inicio" });
        }
        return { cambiados, avisada };
    });
}
