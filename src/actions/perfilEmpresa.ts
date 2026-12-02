"use server"
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getUsuarioAutenticado } from "@/lib/auth/requireUser";
import { RolUsuario, type Empresa, type Prisma } from "@prisma/client";
import { guardarArchivo, eliminarArchivo } from "@/lib/uploadService";
import { validarImagenSegura, validarPdfSeguro } from "@/lib/fileSecurity";
import { toTitleCase } from "@/lib/toTitleCase";
import { calcularProgresoEmpresa } from "@/lib/perfilEmpresa";
import { empresaEditaPerfilPublico, empresaEditable, esTransicionValida, exigePerfilPublicoCompleto } from "@/lib/transicionesEmpresa";
import { encodeId } from "@/lib/hash";
import { avisarSolicitudAAdmins } from "@/lib/notificaciones/solicitudEmpresa";
import { z } from "zod";
import { ACTOR_EMPRESA, OBJETIVO_EMPRESA, registrarEnBitacora } from "@/lib/cuentas/bitacora";
import { ACCION_SOLICITUD_ENVIADA } from "@/lib/empresas/accionesBitacora";
import {
    diferencias, huellaImagen, registraCambiosDePerfil, registrarEdicionPerfilPublico, type CambioPerfil,
} from "@/lib/empresas/cambiosPerfilPublico";

const ERROR_EMPRESA_NO_EDITABLE = "No puedes editar el perfil en el estado actual de la empresa.";
const ERROR_CONFLICTO_EMPRESA = "El perfil o el estado de tu empresa cambió. Recarga la página e intenta de nuevo.";
// DEC-017, DEC-070: la aprobada reemplaza, pero no quita (textos provisionales, fila 13 de «Detalles por definir»)
const ERROR_DESCRIPCION_OBLIGATORIA = "Tu empresa está verificada: la descripción no puede quedar vacía.";
const ERROR_LOGO_OBLIGATORIO = "Tu empresa está verificada: puedes cambiar el logo, pero no quitarlo.";
const ERROR_ULTIMA_FOTO = "Tu empresa está verificada: debe quedar al menos una foto. Sube la nueva antes de quitar la última.";

function condicionEmpresaActual(empresa: Empresa, usuarioId: number) {
    return {
        id: empresa.id,
        usuarioId,
        estatus_verificacion: empresa.estatus_verificacion,
        updatedAt: empresa.updatedAt,
    };
}

/**
 * HZ-115: la lista de fotos observada, como condición de la escritura (DEC-070). Una empresa registrada antes de este
 * arreglo tiene la columna en NULL, que Prisma lee como `[]`; `equals: []` no la encuentra, así que la primera foto
 * fallaba siempre con «El perfil o el estado de tu empresa cambió».
 */
function condicionFotosObservadas(fotos: string[]) {
    if (fotos.length > 0) return { fotos_empresa: { equals: fotos } };
    return { OR: [{ fotos_empresa: { equals: null } }, { fotos_empresa: { isEmpty: true } }] };
}

function revalidarPerfilEmpresa(empresaId: number) {
    revalidatePath("/empresa", "layout");
    revalidatePath("/empresa/inicio");
    revalidatePath("/empresa/perfil-empresa");
    revalidatePath("/empresa/perfil-empresa/editar", "layout");
    revalidatePath(`/perfil-publico-empresa/${encodeId(empresaId)}`);
    revalidatePath("/admin", "layout");
}

/**
 * DEC-092: guarda un cambio del perfil público. Si la empresa ya fue aprobada alguna vez y algo cambió, también lo deja
 * en su historial, en la misma operación. Devuelve `false` si la empresa cambió mientras tanto.
 */
async function guardarPerfilPublico(
    empresa: Empresa, where: Prisma.EmpresaWhereInput, data: Prisma.EmpresaUpdateManyMutationInput, cambio: CambioPerfil | null,
): Promise<boolean> {
    if (!cambio || !registraCambiosDePerfil(empresa)) {
        return (await prisma.empresa.updateMany({ where, data })).count === 1;
    }
    return prisma.$transaction(async (tx) => {
        if ((await tx.empresa.updateMany({ where, data })).count !== 1) return false;
        await registrarEdicionPerfilPublico(tx, empresa, cambio);
        return true;
    });
}

const datosLegalesEmpresaSchema = z.object({
    rfc: z.string().trim().toUpperCase().regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, "RFC inválido."),
    razon_social: z.string().trim().min(3).max(200),
    estado: z.string().trim().min(1),
    municipio: z.string().trim().min(1),
});

const datosContactoEmpresaSchema = z.object({
    nombre: z.string().trim().min(2).max(100),
    apellidoPaterno: z.string().trim().min(2).max(100),
    apellidoMaterno: z.string().trim().max(100).optional().or(z.literal("")),
    cargo_contacto: z.string().trim().min(2).max(150),
    telefono_contacto: z.string().trim().regex(/^(\d{10})?$/).optional(),
    contactoAutorizado: z.boolean().refine((value) => value, "Confirma que estás autorizado para gestionar vacantes de la empresa."),
});

const urlMarketingSchema = z.string().trim().refine(
    (value) => value === "" || z.url({ protocol: /^https?$/i }).safeParse(value).success,
    "Ingresa una URL válida (ej: https://...)",
).optional();

const telefonoEmpresaSchema = z.object({
    telefono_contacto: z.string().trim().regex(/^(\d{10})?$/, "El teléfono debe tener 10 dígitos.").optional(),
});

const datosMarketingEmpresaSchema = z.object({
    descripcion: z.string().trim().max(1000, "Máximo 1000 caracteres").optional(),
    sitio_web: urlMarketingSchema,
    linkedin: urlMarketingSchema,
    facebook: urlMarketingSchema,
});

// =============================================================================
// PASO 1: Datos Legales y Ubicación
// =============================================================================
export async function guardarPaso1Empresa(data: unknown) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario?.empresa) return { error: "No autorizado" };
        const empresa = usuario.empresa;
        if (!empresaEditable(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const parsed = datosLegalesEmpresaSchema.safeParse(data);
        if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Revisa los datos legales." };

        // Verificar que el RFC no esté ya en uso por OTRA empresa
        const rfcExistente = await prisma.empresa.findFirst({
            where: {
                rfc: parsed.data.rfc,
                NOT: { usuarioId: usuario.id }
            }
        });
        if (rfcExistente) return { error: "Este RFC ya está registrado por otra empresa." };

        const cambioDatosFiscales =
            empresa.rfc !== parsed.data.rfc ||
            empresa.razon_social !== parsed.data.razon_social;

        const guardada = await prisma.$transaction(async (tx) => {
            const actualizacion = await tx.empresa.updateMany({
                where: {
                    ...condicionEmpresaActual(empresa, usuario.id),
                    rfc: empresa.rfc,
                    razon_social: empresa.razon_social,
                },
                data: parsed.data,
            });
            if (actualizacion.count !== 1) return false;

            if (cambioDatosFiscales) {
                await tx.documentoVerificacionEmpresa.updateMany({
                    where: { empresaId: empresa.id },
                    data: {
                        archivoBase64: null,
                        archivoSubidoAt: null,
                        resultado: "PENDIENTE",
                        revisadaAt: null,
                        revisadaPorId: null,
                    },
                });
            }
            return true;
        });
        if (!guardada) return { error: ERROR_CONFLICTO_EMPRESA };

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error guardando paso 1 empresa:", error);
        return { error: "Error al guardar los datos legales" };
    }
}

export async function guardarConstanciaFiscal(formData: FormData) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario?.empresa) return { error: "No autorizado" };
        const empresa = usuario.empresa;
        if (!empresaEditable(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const archivo = formData.get("constanciaFiscal");
        if (!(archivo instanceof File)) return { error: "Selecciona la Constancia de Situación Fiscal en PDF." };

        const validacion = await validarPdfSeguro(archivo, 4 * 1024 * 1024);
        if (!validacion.valido || !validacion.buffer) return { error: validacion.error || "El PDF no es válido." };
        const archivoBase64 = validacion.buffer.toString("base64");
        const archivoSubidoAt = new Date();

        const guardada = await prisma.$transaction(async (tx) => {
            // La escritura condicionada bloquea la empresa hasta terminar el upsert.
            const actualizacion = await tx.empresa.updateMany({
                where: {
                    ...condicionEmpresaActual(empresa, usuario.id),
                    rfc: empresa.rfc,
                    razon_social: empresa.razon_social,
                },
                data: { updatedAt: archivoSubidoAt },
            });
            if (actualizacion.count !== 1) return false;

            await tx.documentoVerificacionEmpresa.upsert({
                where: { empresaId: empresa.id },
                create: { empresaId: empresa.id, archivoBase64, archivoSubidoAt },
                update: {
                    archivoBase64,
                    archivoSubidoAt,
                    resultado: "PENDIENTE",
                    revisadaAt: null,
                    revisadaPorId: null,
                },
            });
            return true;
        });
        if (!guardada) return { error: ERROR_CONFLICTO_EMPRESA };

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error guardando Constancia de Situación Fiscal:", error);
        return { error: "No se pudo guardar la constancia. Intenta de nuevo." };
    }
}

// =============================================================================
// PASO 2: Datos del Reclutador (con auto-capitalización)
// =============================================================================
export async function guardarPaso2Empresa(data: unknown) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario?.empresa) return { error: "No autorizado" };
        const empresa = usuario.empresa;
        if (!empresaEditable(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const parsed = datosContactoEmpresaSchema.safeParse(data);
        if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Revisa los datos del contacto." };

        const telefono = parsed.data.telefono_contacto || null;
        // DEC-092: el teléfono es del perfil público; si ya fue aprobada (y está en correcciones), su cambio se registra
        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), {
            nombre: toTitleCase(parsed.data.nombre),
            apellidoPaterno: toTitleCase(parsed.data.apellidoPaterno),
            apellidoMaterno: parsed.data.apellidoMaterno ? toTitleCase(parsed.data.apellidoMaterno) : null,
            cargo_contacto: toTitleCase(parsed.data.cargo_contacto),
            telefono_contacto: telefono,
            contactoAutorizado: parsed.data.contactoAutorizado,
            contactoAutorizadoAt: new Date(),
        }, diferencias({ telefono: empresa.telefono_contacto }, { telefono }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error guardando paso 2 empresa:", error);
        return { error: "Error al guardar los datos del reclutador" };
    }
}

/**
 * RN-EMP-11: el teléfono es parte del perfil público. La aprobada lo cambia sin tocar el contacto autorizado,
 * que es dato de verificación (DEC-017).
 */
export async function guardarTelefonoEmpresa(data: unknown) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario?.empresa) return { error: "No autorizado" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const parsed = telefonoEmpresaSchema.safeParse(data);
        if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Revisa el teléfono." };

        const telefono = parsed.data.telefono_contacto || null;
        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), { telefono_contacto: telefono },
            diferencias({ telefono: empresa.telefono_contacto }, { telefono }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error guardando el teléfono de la empresa:", error);
        return { error: "No se pudo guardar el teléfono." };
    }
}

// =============================================================================
// PASO 3: Marketing (Descripción, Sitio Web, Enlaces)
// =============================================================================
export async function guardarPaso3Empresa(data: unknown) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario?.empresa) return { error: "No autorizado" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const parsed = datosMarketingEmpresaSchema.safeParse(data);
        if (!parsed.success) return { error: parsed.error.issues[0]?.message || "Revisa la información de marketing." };
        if (exigePerfilPublicoCompleto(empresa.estatus_verificacion) && !parsed.data.descripcion) {
            return { error: ERROR_DESCRIPCION_OBLIGATORIA };
        }

        const nuevos = {
            descripcion: parsed.data.descripcion || null,
            sitioWeb: parsed.data.sitio_web || null,
            linkedin: parsed.data.linkedin || null,
            facebook: parsed.data.facebook || null,
        };
        const enlacesAntes = (empresa.enlaces ?? {}) as Record<string, string | undefined>;
        const cambio = diferencias({
            descripcion: empresa.descripcion, sitioWeb: empresa.sitio_web,
            linkedin: enlacesAntes.linkedin || null, facebook: enlacesAntes.facebook || null,
        }, nuevos);
        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), {
            descripcion: nuevos.descripcion,
            sitio_web: nuevos.sitioWeb,
            enlaces: { linkedin: nuevos.linkedin ?? "", facebook: nuevos.facebook ?? "" },
        }, cambio);
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error guardando paso 3 empresa:", error);
        return { error: "Error al guardar la información de marketing" };
    }
}

// =============================================================================
// LOGO: Subir y eliminar logo de empresa
// =============================================================================
export async function actualizarLogoEmpresa(formData: FormData) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const archivo = formData.get("logo");
        if (!(archivo instanceof File)) return { error: "No se recibió ningún archivo de imagen." };
        const validacion = await validarImagenSegura(archivo, 2 * 1024 * 1024);
        if (!validacion.valido || !validacion.buffer || !validacion.mimeType) {
            return { error: validacion.error || "La imagen no es válida." };
        }

        // Usamos el servicio escalable con tipo y buffer verificados
        const urlLogo = await guardarArchivo(
            archivo,
            "logos",
            `logo-${empresa.id}`,
            validacion.mimeType,
            validacion.buffer
        );

        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), { logo_url: urlLogo },
            diferencias({ logo: huellaImagen(empresa.logo_url) }, { logo: huellaImagen(urlLogo) }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        if (empresa.logo_url && empresa.logo_url !== urlLogo) {
            await eliminarArchivo(empresa.logo_url);
        }

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error al actualizar logo:", error);
        return { error: "Error interno al guardar el logo" };
    }
}

export async function eliminarLogoEmpresa() {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };
        if (exigePerfilPublicoCompleto(empresa.estatus_verificacion)) return { error: ERROR_LOGO_OBLIGATORIO };

        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), { logo_url: null },
            diferencias({ logo: huellaImagen(empresa.logo_url) }, { logo: null }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        if (empresa.logo_url) await eliminarArchivo(empresa.logo_url);

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch {
        return { error: "No se pudo eliminar el logo" };
    }
}

// =============================================================================
// BANNER: Subir y eliminar banner de empresa (Panorámico)
// =============================================================================
export async function actualizarBannerEmpresa(formData: FormData) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const archivo = formData.get("banner");
        if (!(archivo instanceof File)) return { error: "No se recibió ningún archivo de imagen." };
        const validacion = await validarImagenSegura(archivo, 3 * 1024 * 1024);
        if (!validacion.valido || !validacion.buffer || !validacion.mimeType) {
            return { error: validacion.error || "La imagen no es válida." };
        }

        const urlBanner = await guardarArchivo(
            archivo,
            "banners",
            `banner-${empresa.id}`,
            validacion.mimeType,
            validacion.buffer
        );

        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), { banner_url: urlBanner },
            diferencias({ banner: huellaImagen(empresa.banner_url) }, { banner: huellaImagen(urlBanner) }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        if (empresa.banner_url && empresa.banner_url !== urlBanner) {
            await eliminarArchivo(empresa.banner_url);
        }

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error al actualizar banner:", error);
        return { error: "Error interno al guardar el banner" };
    }
}

export async function eliminarBannerEmpresa() {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        const guardado = await guardarPerfilPublico(empresa, condicionEmpresaActual(empresa, usuario.id), { banner_url: null },
            diferencias({ banner: huellaImagen(empresa.banner_url) }, { banner: null }));
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        if (empresa.banner_url) await eliminarArchivo(empresa.banner_url);

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch {
        return { error: "No se pudo eliminar el banner" };
    }
}

// =============================================================================
// FOTOS DE INSTALACIONES: Agregar y eliminar
// =============================================================================
export async function agregarFotoEmpresa(formData: FormData) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };

        // Límite de 5 fotos
        if (empresa.fotos_empresa.length >= 5) {
            return { error: "Máximo 5 fotos permitidas. Elimina una para subir otra." };
        }

        const archivo = formData.get("foto");
        if (!(archivo instanceof File)) return { error: "No se recibió ningún archivo de imagen." };
        const validacion = await validarImagenSegura(archivo, 3 * 1024 * 1024);
        if (!validacion.valido || !validacion.buffer || !validacion.mimeType) {
            return { error: validacion.error || "La imagen no es válida." };
        }

        const urlFoto = await guardarArchivo(
            archivo,
            "empresas-fotos",
            `empresa-${empresa.id}`,
            validacion.mimeType,
            validacion.buffer
        );

        const total = empresa.fotos_empresa.length;
        const guardado = await guardarPerfilPublico(empresa, {
            ...condicionEmpresaActual(empresa, usuario.id),
            ...condicionFotosObservadas(empresa.fotos_empresa),
        }, { fotos_empresa: { push: urlFoto } },
        { antes: { fotos: total }, despues: { fotos: total + 1, fotoAgregada: huellaImagen(urlFoto) } });
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };

        revalidarPerfilEmpresa(empresa.id);
        return { success: true, url: urlFoto };
    } catch (error) {
        console.error("Error al agregar foto:", error);
        return { error: "Error al subir la foto" };
    }
}

export async function eliminarFotoEmpresa(urlFoto: string) {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;
        if (!empresaEditaPerfilPublico(empresa.estatus_verificacion)) return { error: ERROR_EMPRESA_NO_EDITABLE };
        if (!empresa.fotos_empresa.includes(urlFoto)) return { error: "La foto no pertenece a tu empresa." };
        // DEC-070: la condición sobre la lista observada impide que dos borrados en paralelo la dejen vacía
        if (exigePerfilPublicoCompleto(empresa.estatus_verificacion) && empresa.fotos_empresa.length <= 1) {
            return { error: ERROR_ULTIMA_FOTO };
        }

        // Filtramos la foto eliminada del array
        const fotosActualizadas = empresa.fotos_empresa.filter(url => url !== urlFoto);

        const guardado = await guardarPerfilPublico(empresa, {
            ...condicionEmpresaActual(empresa, usuario.id),
            ...condicionFotosObservadas(empresa.fotos_empresa),
        }, { fotos_empresa: fotosActualizadas },
        { antes: { fotos: empresa.fotos_empresa.length }, despues: { fotos: fotosActualizadas.length, fotoQuitada: huellaImagen(urlFoto) } });
        if (!guardado) return { error: ERROR_CONFLICTO_EMPRESA };
        await eliminarArchivo(urlFoto);

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch {
        return { error: "No se pudo eliminar la foto" };
    }
}

// =============================================================================
// ENVIAR SOLICITUD DE VERIFICACIÓN
// =============================================================================
export async function enviarSolicitudVerificacion() {
    try {
        const usuario = await getUsuarioAutenticado({
            rolesPermitidos: [RolUsuario.EMPRESA], incluirDetalles: false,
        });
        if (!usuario) return { error: "No autorizado" };
        if (!usuario.empresa) return { error: "Empresa no encontrada" };
        const empresa = usuario.empresa;

        if (!esTransicionValida(empresa.estatus_verificacion, "PENDIENTE", "EMPRESA")) {
            return { error: "Tu solicitud ya fue enviada o no se puede reenviar." };
        }

        const constanciaFiscal = await prisma.documentoVerificacionEmpresa.findUnique({
            where: { empresaId: empresa.id },
            select: { archivoSubidoAt: true, resultado: true },
        });
        const constanciaFiscalLista =
            constanciaFiscal?.resultado === "VALIDADA" ||
            (constanciaFiscal?.resultado === "PENDIENTE" && Boolean(constanciaFiscal.archivoSubidoAt));
        if (!constanciaFiscalLista) {
            return { error: "Adjunta la Constancia de Situación Fiscal para enviar tu expediente a revisión." };
        }
        const { progreso } = calcularProgresoEmpresa({ ...empresa, constanciaFiscalLista });

        if (progreso < 100) {
            return { error: `Tu perfil está al ${progreso}%. Complétalo al 100% para poder enviar la solicitud.` };
        }

        // RN-ADM-10 (DEC-051): la fecha del envío o reenvío; RN-ADM-07 (DEC-050): el envío queda en la bitácora
        const enviada = await prisma.$transaction(async (tx) => {
            const enviadaAt = new Date();
            const actualizacion = await tx.empresa.updateMany({
                where: condicionEmpresaActual(empresa, usuario.id),
                data: {
                    estatus_verificacion: "PENDIENTE",
                    motivo_rechazo: null, // Limpiar el motivo de rechazo anterior si existía
                    solicitudEnviadaAt: enviadaAt,
                }
            });
            if (actualizacion.count !== 1) return false;
            await registrarEnBitacora(tx, {
                actor: { tipo: ACTOR_EMPRESA }, accion: ACCION_SOLICITUD_ENVIADA, objetivoTipo: OBJETIVO_EMPRESA,
                objetivoId: empresa.id, antes: { estatus: empresa.estatus_verificacion }, despues: { estatus: "PENDIENTE" },
            });
            // RN-NOT-05, RN-ADM-08 (DEC-055, KAN-43): cada admin activo recibe aviso en su campana y correo
            await avisarSolicitudAAdmins(tx, {
                empresaId: empresa.id, nombreComercial: empresa.nombre_comercial,
                reenvio: empresa.estatus_verificacion !== "SIN_ENVIAR", enviadaAt,
            });
            return true;
        });
        if (!enviada) return { error: ERROR_CONFLICTO_EMPRESA };

        revalidarPerfilEmpresa(empresa.id);
        return { success: true };
    } catch (error) {
        console.error("Error al enviar solicitud:", error);
        return { error: "Error al enviar la solicitud de verificación" };
    }
}
