import fs from "node:fs";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { SignJWT } from "jose";
import { ARCHIVO_CLAVES, E2E, entornoApp } from "./entorno";
import { ARCHIVOS } from "./archivos";
import { bd, usuarioPorCorreo } from "./bd";
import { codigoDe } from "./correo";
import { expect } from "./fixtures";

// Acciones de pantalla que repiten varias pruebas. Usan los textos y roles que ve la persona, no selectores internos.

export type Claves = { admin: string; empresas: string; prueba: string };
export function claves(): Claves {
    return JSON.parse(fs.readFileSync(ARCHIVO_CLAVES, "utf8"));
}

const sufijo = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;
const azar = (n: number, abc: string) => Array.from({ length: n }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
export const correoAlumnoNuevo = () => `al${sufijo()}@utchetumal.edu.mx`;
export const correoEmpresaNuevo = () => `rh.${sufijo()}@empresa-prueba.mx`;
export const matriculaNueva = () => `23${String(Date.now()).slice(-6)}${azar(2, "0123456789")}`;
export const rfcNuevo = () => `${azar(3, "ABCDEFGHJKLMNPRSTUVWXYZ")}20${azar(1, "01")}${azar(1, "12")}1${azar(1, "1234567")}${azar(3, "ABCDEFGHJKLMNPRSTUVWXYZ0123456789")}`;

/** El formulario de registro ignora un clic a menos de 0.6 s del anterior (evita el doble clic). */
const pausaDobleClic = (page: Page) => page.waitForTimeout(700);

export async function iniciarSesion(page: Page, { correo, clave, tipo = "estudiante" }: { correo: string; clave: string; tipo?: "estudiante" | "empresa" }) {
    const empresa = tipo === "empresa";
    await page.goto(`/login${empresa ? "?tipo=empresa" : ""}`);
    await page.getByRole("textbox", { name: empresa ? "Correo Electrónico de la Empresa" : "Correo Institucional o Personal" }).fill(correo);
    await page.getByRole("textbox", { name: "Contraseña" }).fill(clave);
    await page.getByRole("button", { name: empresa ? "Ingresar como Empresa" : "Ingresar a Joby" }).click();
}

export async function iniciarSesionYEsperar(page: Page, datos: Parameters<typeof iniciarSesion>[1]) {
    await iniciarSesion(page, datos);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    await page.waitForLoadState("networkidle");
}

/** Entra como ese usuario sin pasar por el login (cuando el login no es lo que se prueba). */
export async function entrarComo(context: BrowserContext, correo: string) {
    const usuario = await usuarioPorCorreo(correo);
    const clave = new TextEncoder().encode(entornoApp().SESSION_SECRET);
    const token = await new SignJWT({ userId: usuario.id, sv: usuario.sesionVersion })
        .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("1d").sign(clave);
    await context.clearCookies();
    await context.addCookies([{ name: "session", value: token, domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" }]);
}

export async function entrarAdmin(page: Page) {
    await page.goto("/admin/login");
    await page.getByRole("textbox", { name: "Correo Institucional" }).fill("admin@utchetumal.edu.mx");
    await page.getByRole("textbox", { name: "Clave de Seguridad" }).fill(claves().admin);
    await page.getByRole("button", { name: "Ingresar al Sistema" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/admin/login"));
    await page.waitForLoadState("networkidle");
}

/** El primer ingreso del superadmin pide su nombre (lo crea el script sin nombre). */
export async function completarNombreAdminSiHaceFalta(page: Page) {
    const titulo = page.getByRole("heading", { name: "Bienvenido al Sistema" });
    if (!(await titulo.isVisible().catch(() => false))) return;
    await page.getByRole("textbox", { name: "Nombre(s) *" }).fill("Laura");
    await page.getByRole("textbox", { name: "Apellido Paterno *" }).fill("Canché");
    await page.getByRole("textbox", { name: "Apellido Materno" }).fill("Uc");
    await page.getByRole("button", { name: "Comenzar a Administrar" }).click();
    // HZ-116: el panel debe aparecer solo, sin recargar
    await expect(titulo).toBeHidden({ timeout: 10_000 });
}

export async function elegirEnCombo(page: Page, combo: Locator, texto: string, opcion: RegExp) {
    await combo.click();
    await page.keyboard.type(texto, { delay: 30 });
    await page.getByRole("option", { name: opcion }).first().click();
}

export async function escribirCodigo(page: Page, codigo: string) {
    await page.getByRole("textbox").first().click();
    await page.keyboard.type(codigo, { delay: 60 });
    const boton = page.getByRole("button", { name: "Verificar cuenta" });
    if (await boton.isEnabled().catch(() => false)) await boton.click().catch(() => {});
}

/** Aviso de error (toast) que muestra la pantalla. */
export const avisoDeError = (page: Page) => page.locator("[data-sonner-toast][data-type=error]").first();

// ---------- Empresa ----------

export type DatosEmpresa = { correo: string; rfc: string; nombre: string };

export async function llenarRegistroEmpresa(page: Page, d: DatosEmpresa, clave = claves().prueba) {
    await page.goto("/registro?tipo=empresa");
    await page.getByRole("textbox", { name: "Correo Corporativo de Contacto *" }).fill(d.correo);
    await page.getByRole("textbox", { name: "Contraseña *", exact: true }).fill(clave);
    await page.getByRole("textbox", { name: "Confirmar contraseña *" }).fill(clave);
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "Datos Corporativos y Privacidad" }).waitFor();
    await page.getByRole("textbox", { name: "Nombre Comercial de la Empresa *" }).fill(d.nombre);
    await page.getByRole("textbox", { name: "RFC Corporativo (Opcional)" }).fill(d.rfc);
    await page.getByRole("textbox", { name: "Nombre(s) *" }).fill("Gabriela");
    await page.getByRole("textbox", { name: "Cargo en la Empresa *" }).fill("Coordinadora de Recursos Humanos");
    await page.getByRole("textbox", { name: "Primer Apellido *" }).fill("Mendoza");
    await page.getByRole("checkbox", { name: /Consentimiento Corporativo/ }).check();
    await pausaDobleClic(page);
    await page.getByRole("button", { name: "Finalizar y Crear Cuenta" }).click();
}

export async function registrarEmpresa(page: Page, d: DatosEmpresa) {
    await llenarRegistroEmpresa(page, d);
    await page.waitForURL(/verificar-correo/);
    await escribirCodigo(page, await codigoDe(d.correo));
    await page.waitForURL(/\/empresa\/inicio/, { timeout: 20_000 });
}

export async function completarPerfilEmpresa(page: Page, razonSocial: string) {
    await page.goto("/empresa/perfil-empresa/editar/paso-1");
    await page.getByRole("textbox", { name: /Grupo Experiencias Xcaret/ }).fill(razonSocial);
    await elegirEnCombo(page, page.getByRole("combobox").first(), "Quintana", /Quintana Roo/);
    await elegirEnCombo(page, page.getByRole("combobox").nth(1), "Oth", /Othón P\. Blanco/);
    await page.locator('input[type="file"]').first().setInputFiles(ARCHIVOS.constancia);
    await page.getByRole("button", { name: "Guardar y Continuar" }).click();
    await page.waitForURL(/paso-2/);
    await page.getByRole("textbox", { name: "9831234567" }).fill("9831234567");
    await page.getByRole("checkbox", { name: /Confirmo que estoy autorizado/ }).check();
    await page.getByRole("button", { name: "Guardar y Continuar" }).click();
    await page.waitForURL(/paso-3/);
    await page.locator('input[aria-label="Cambiar logo"]').setInputFiles(ARCHIVOS.logo);
    await page.getByRole("button", { name: "Guardar logo" }).click();
    await page.getByText("Logo de empresa actualizado").first().waitFor();
    await page.getByRole("textbox", { name: /Cuéntale a los candidatos/ }).fill(
        "Restaurante de cocina yucateca en Chetumal. Buscamos talento de la UT para cocina, servicio y administración.");
    await page.locator('input[type="file"]:not([aria-label])').first().setInputFiles(ARCHIVOS.foto);
    // HZ-115: la primera foto debe subir sin error
    await page.getByText("Foto subida correctamente").first().waitFor();
    await page.getByRole("button", { name: "Finalizar y Ver Perfil" }).click();
    await page.waitForURL((u) => !u.pathname.includes("/editar/"));
}

export async function enviarSolicitud(page: Page) {
    await page.goto("/empresa/inicio");
    await page.getByRole("button", { name: "Enviar Solicitud" }).click();
    await page.getByRole("heading", { name: "Solicitud en Revisión" }).waitFor();
}

export async function abrirFichaEmpresa(page: Page, rfc: string) {
    await page.goto(`/admin/empresas?q=${encodeURIComponent(rfc)}`);
    await page.getByRole("row", { name: new RegExp(rfc) }).getByRole("link", { name: "Ver ficha" }).click();
    await page.waitForURL(/\/admin\/empresas\/\d+/);
    await page.waitForLoadState("networkidle");
}

export async function aprobarEmpresa(page: Page, rfc: string) {
    await abrirFichaEmpresa(page, rfc);
    await page.getByRole("button", { name: "2 Docs Legales" }).click();
    await page.getByRole("button", { name: "Datos coinciden y CSF tiene máximo 3 meses" }).click();
    await page.getByText("Constancia validada").first().waitFor();
    await page.getByRole("button", { name: "Aprobar", exact: true }).click();
    await page.getByRole("button", { name: "Confirmar Aprobación" }).click();
    await page.getByText("APROBADA", { exact: true }).first().waitFor();
}

/** Deja una empresa aprobada sin pasar por la pantalla (para pruebas que no tratan de la revisión). */
export async function empresaAprobadaPorBD(correo: string) {
    const usuario = await usuarioPorCorreo(correo);
    await bd().empresa.update({ where: { id: usuario.empresa!.id }, data: { estatus_verificacion: "APROBADA", primeraAprobacionAt: new Date() } });
}

export type DatosVacante = { titulo: string; tipo: string; modalidad: string; min: number; max: number; descripcion: string; habilidades: string[] };

export async function crearVacante(page: Page, v: DatosVacante, diasCierre = 30) {
    await page.goto("/empresa/vacantes");
    await page.getByRole("button", { name: /Crear Nueva Vacante|Publicar mi primera vacante/ }).first().click();
    await page.getByRole("heading", { name: "Nueva Vacante" }).waitFor();
    await page.getByRole("textbox", { name: "Título de la oferta *" }).fill(v.titulo);
    await page.getByRole("textbox", { name: "Descripción del puesto *" }).fill(v.descripcion);
    await page.getByRole("combobox", { name: "Tipo de contrato" }).selectOption({ label: v.tipo });
    await page.getByRole("combobox", { name: "Modalidad" }).selectOption({ label: v.modalidad });
    await elegirEnCombo(page, page.getByRole("combobox").filter({ hasText: "Buscar estado..." }), "Quintana", /Quintana Roo/);
    await elegirEnCombo(page, page.getByRole("combobox").filter({ hasText: /municipio|Buscar/i }).last(), "Oth", /Othón P\. Blanco/);
    await page.getByRole("spinbutton", { name: /(Sueldo|Beca) mín\./ }).fill(String(v.min));
    await page.getByRole("spinbutton", { name: /(Sueldo|Beca) máx\./ }).fill(String(v.max));
    const cierre = new Date(Date.now() + diasCierre * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Cancun" });
    await page.getByRole("textbox", { name: "Cierre de vacante *" }).fill(cierre);
    for (const h of v.habilidades) {
        await page.getByRole("textbox", { name: /React, Cocina Mexicana/ }).fill(h);
        await page.getByRole("textbox", { name: /React, Cocina Mexicana/ }).press("Enter");
    }
    await page.getByRole("button", { name: "Publicar vacante" }).click();
    await page.getByRole("button", { name: "Confirmar publicación" }).click();
    await page.getByRole("heading", { name: "Nueva Vacante" }).waitFor({ state: "hidden" });
    await page.getByRole("heading", { name: v.titulo, exact: true }).first().waitFor();
}

export function tarjetaVacante(page: Page, titulo: string) {
    return page.locator("div").filter({ has: page.getByRole("heading", { name: titulo, exact: true }) })
        .filter({ has: page.getByRole("button", { name: "Ver detalles" }) }).last();
}

// ---------- Estudiante ----------

export type DatosAlumno = { correo: string; matricula: string; nombre?: string; carrera?: string };

export async function llenarRegistroAlumno(page: Page, d: DatosAlumno, clave = claves().prueba) {
    await page.goto("/registro");
    await page.getByRole("textbox", { name: "Correo Institucional UT Chetumal *" }).fill(d.correo);
    await page.getByRole("textbox", { name: "Contraseña *", exact: true }).fill(clave);
    await page.getByRole("textbox", { name: "Confirmar contraseña *" }).fill(clave);
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "Identidad Estudiantil" }).waitFor();
    await page.getByRole("textbox", { name: "Nombre(s) *" }).fill(d.nombre ?? "Luis Fernando");
    await page.getByRole("textbox", { name: "Primer Apellido *" }).fill("Chi");
    await page.getByRole("textbox", { name: "Segundo Apellido (Opcional)" }).fill("May");
    await page.getByRole("textbox", { name: "Matrícula Universitaria (10 dígitos) *" }).fill(d.matricula);
    await page.getByRole("textbox", { name: "Confirma tu matrícula *" }).fill(d.matricula);
    await pausaDobleClic(page);
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("heading", { name: "Perfil Académico y Privacidad" }).waitFor();
    await page.getByRole("combobox", { name: "Carrera en la UT Chetumal *" }).selectOption({ label: d.carrera ?? "TSU en Gastronomía" });
    await page.getByRole("combobox", { name: "Cuatrimestre Cursado *" }).selectOption({ label: "5º Cuatrimestre" });
    await page.getByRole("checkbox", { name: /Consentimiento Legal Obligatorio/ }).check();
    await pausaDobleClic(page);
    await page.getByRole("button", { name: "Finalizar y Crear Cuenta" }).click();
}

export async function registrarAlumno(page: Page, d: DatosAlumno) {
    await llenarRegistroAlumno(page, d);
    await page.waitForURL(/verificar-correo/);
    await escribirCodigo(page, await codigoDe(d.correo));
    await page.waitForURL((u) => !u.pathname.startsWith("/verificar-correo"), { timeout: 20_000 });
}

export async function completarPerfilAlumno(page: Page) {
    await page.goto("/perfil/editar/paso-1");
    await page.getByRole("textbox", { name: "Teléfono de contacto (opcional)" }).fill("9831112233");
    await page.getByRole("button", { name: "Estadía Profesional" }).click();
    await page.getByRole("button", { name: "Medio Tiempo" }).click();
    await page.getByRole("textbox", { name: /Cuéntale a las empresas/ }).fill(
        "Estudio Gastronomía en la UT Chetumal y busco mi estadía en un restaurante de cocina regional.");
    await page.getByRole("button", { name: "Guardar y Continuar" }).click();
    await page.waitForURL(/paso-2/);
    const campo = page.getByRole("textbox", { name: "Escribe para buscar o añadir..." });
    for (const h of ["Cocina regional", "Atención al cliente"]) {
        await campo.fill(h);
        await campo.press("Enter");
    }
    await page.getByText("2/15").waitFor();
    await page.getByRole("button", { name: "Guardar y Continuar" }).click();
    await page.waitForURL(/paso-3/);
    await page.locator('input[type="file"][accept*="pdf"]').first().setInputFiles(ARCHIVOS.cv);
    await page.getByText("Mi Currículum Subido").waitFor();
    await page.getByRole("button", { name: "Finalizar y Ver Perfil" }).click();
    await page.waitForURL((u) => !u.pathname.includes("/editar/"));
}

export async function abrirVacante(page: Page, titulo: string, busqueda = titulo) {
    await page.goto(`/vacantes?q=${encodeURIComponent(busqueda)}`);
    const tarjeta = page.getByRole("article").filter({ has: page.getByRole("heading", { name: titulo, exact: true }) });
    await tarjeta.getByRole("link", { name: "Ver detalle" }).first().click();
    await page.waitForURL((u) => !u.pathname.startsWith("/vacantes"));
    await page.waitForLoadState("networkidle");
}

export async function postularse(page: Page) {
    await page.getByRole("button", { name: "Enviar mi Postulación ahora" }).click();
    const d = page.getByRole("dialog", { name: "Postularse a Vacante" });
    await d.waitFor();
    const estadia = d.getByRole("checkbox", { name: /trámites de estadía/ });
    if (await estadia.count()) await estadia.check();
    await d.getByRole("button", { name: /Usar mi CV del perfil/ }).click();
    await d.getByRole("button", { name: "Confirmar y Enviar Postulación" }).click();
    await d.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Solicitud Enviada con Éxito" }).waitFor();
}

/** En el expediente de un candidato: abre «Calificar / Decidir» y confirma la opción. */
export async function decidir(page: Page, opcion: "En Revisión" | "Seleccionar" | "Rechazar", mensaje?: string) {
    await page.getByRole("button", { name: "Calificar / Decidir Candidato" }).click();
    await page.getByText("Selecciona el nuevo estatus", { exact: false }).first().waitFor();
    await page.getByRole("button", { name: opcion, exact: true }).click();
    if (mensaje) await page.locator("textarea").first().fill(mensaje);
    await page.getByRole("button", { name: /confirmar decisión/i }).click();
}

export const URL_BASE = E2E.base;
