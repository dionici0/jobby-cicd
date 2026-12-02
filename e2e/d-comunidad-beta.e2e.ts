import type { Page } from "@playwright/test";
import { test, expect, paso } from "./apoyo/fixtures";
import { completarNombreAdminSiHaceFalta, correoAlumnoNuevo, entrarAdmin, entrarComo, matriculaNueva, registrarAlumno } from "./apoyo/acciones";
import { bd, usuarioPorCorreo } from "./apoyo/bd";
import { esperarCorreo, ultimoCorreoId } from "./apoyo/correo";

// DEC-096: la comunidad se enciende en beta con el chat apagado. Un estudiante publica, otro comenta, borrar una
// respuesta no se lleva el hilo (HZ-136), los reportes llegan a la campana del admin y sus medidas tienen efecto.

const marca = Date.now().toString(36);
const PUBLICACION = `Terminé mi sistema de inventarios para la cafetería (${marca})`;
const COMENTARIO_1 = `¡Qué buen proyecto! ¿Qué usaste? (${marca})`;
const COMENTARIO_2 = `Esto es spam, compra seguidores aquí (${marca})`;
const RESPUESTA = `Gracias, usé Next.js y PostgreSQL (${marca})`;

const tarjeta = (page: Page) => page.locator("article, div").filter({ hasText: PUBLICACION }).filter({ has: page.getByRole("button", { name: /comentario/ }) }).last();

async function abrirComentarios(page: Page) {
    await page.goto("/comunidad");
    await tarjeta(page).getByRole("button", { name: /comentario/ }).click();
}

async function reportar(page: Page, dentroDe: ReturnType<Page["locator"]>) {
    await dentroDe.getByRole("button", { name: "Reportar" }).first().click();
    await page.getByRole("button", { name: "Enviar Reporte" }).click();
    await expect(page.getByText(/Reporte recibido/).last()).toBeVisible();
}

async function reporteDe(donde: { publicacionId?: number; comentarioId?: number }) {
    return bd().reporte.findFirstOrThrow({ where: { ...donde, estatus: "PENDIENTE" }, orderBy: { id: "desc" } });
}

async function aplicarMedida(page: Page, reporteId: number, medida: RegExp, motivo: string, resultado: string) {
    await page.goto(`/admin/moderacion?reporte=${reporteId}`);
    const caso = page.getByRole("region", { name: "Caso" });
    await expect(caso.getByRole("heading", { name: new RegExp(`Caso #${reporteId}`) })).toBeVisible();
    await caso.getByRole("radio", { name: medida }).check();
    await caso.getByLabel(/Motivo/).fill(motivo);
    await caso.getByRole("button", { name: "Aplicar medida" }).click();
    await expect(page.getByText(resultado)).toBeVisible();
}

test("D1 · DEC-096 HZ-136 la comunidad en beta: publicar, comentar, borrar una respuesta sin perder el hilo, reportar y moderar", async ({ page, context }) => {
    test.setTimeout(240_000);
    const ana = { correo: correoAlumnoNuevo(), matricula: matriculaNueva(), nombre: "Ana" };
    const beto = { correo: correoAlumnoNuevo(), matricula: matriculaNueva(), nombre: "Beto" };

    await paso(page, "Dos estudiantes se registran", async () => {
        await registrarAlumno(page, ana);
        await context.clearCookies();
        await registrarAlumno(page, beto);
    });

    await paso(page, "Ana ve la comunidad en beta y, sin «Presencia Social», el aviso para activarla", async () => {
        await entrarComo(context, ana.correo);
        await page.goto("/comunidad");
        await expect(page.getByText(/está en beta: la estamos probando/)).toBeVisible();
        await expect(page.getByRole("button", { name: "Compartir Proyecto / Logro" })).toHaveCount(0);
        await page.getByText(/Para publicar y comentar, activa/).getByRole("link", { name: "Configuración" }).click();
        await page.getByRole("checkbox", { name: "Presencia Social en Joby" }).check({ force: true });
        await page.getByRole("button", { name: "Guardar Preferencias de Comunidad" }).click();
        await expect.poll(async () => (await bd().perfilComunidad.findFirst({
            where: { estudiante: { usuario: { correo: ana.correo } } }, select: { presenciaSocialActiva: true },
        }))?.presenciaSocialActiva).toBe(true);
    });

    await paso(page, "Ana publica en el muro", async () => {
        await page.goto("/comunidad");
        await page.getByRole("button", { name: "Compartir Proyecto / Logro" }).click();
        await page.getByPlaceholder(/Qué estás aprendiendo/).fill(PUBLICACION);
        await page.getByRole("button", { name: "Publicar", exact: true }).click();
        await expect(page.getByText(PUBLICACION)).toBeVisible();
    });

    await paso(page, "Beto (con su presencia activa) comenta dos veces y reporta la publicación", async () => {
        const usuario = await usuarioPorCorreo(beto.correo);
        await bd().perfilComunidad.upsert({
            where: { estudianteId: usuario.estudiante!.id },
            create: { estudianteId: usuario.estudiante!.id, presenciaSocialActiva: true },
            update: { presenciaSocialActiva: true },
        });
        await entrarComo(context, beto.correo);
        await abrirComentarios(page);
        for (const texto of [COMENTARIO_1, COMENTARIO_2]) {
            await page.getByPlaceholder("Escribe un comentario profesional...").fill(texto);
            await page.getByRole("button", { name: "Enviar comentario" }).click();
            await expect(page.getByText(texto)).toBeVisible();
        }
        await reportar(page, tarjeta(page));
    });

    await paso(page, "HZ-136 Ana responde y borra su respuesta: el comentario de Beto se queda", async () => {
        await entrarComo(context, ana.correo);
        await abrirComentarios(page);
        const comentarioDeBeto = page.locator("div").filter({ hasText: COMENTARIO_1 }).filter({ has: page.getByRole("button", { name: "Responder" }) }).last();
        await comentarioDeBeto.getByRole("button", { name: "Responder" }).click();
        await page.getByPlaceholder(/Responder a Beto/).fill(RESPUESTA);
        await page.getByRole("button", { name: "Enviar respuesta" }).click();
        await expect(page.getByText(RESPUESTA)).toBeVisible();

        await page.getByRole("button", { name: "Eliminar respuesta" }).click();
        await page.getByRole("group", { name: "¿Eliminar respuesta?" }).getByRole("button", { name: "Sí" }).click();
        await expect(page.getByText(RESPUESTA)).toHaveCount(0);
        await expect(page.getByText(COMENTARIO_1)).toBeVisible();
        expect(await bd().comentarioPublicacion.findFirstOrThrow({ where: { contenido: COMENTARIO_1 } })).toMatchObject({ activo: true });
    });

    await paso(page, "Ana reporta los dos comentarios de Beto", async () => {
        for (const texto of [COMENTARIO_1, COMENTARIO_2]) {
            const comentario = page.locator("div").filter({ hasText: texto }).filter({ has: page.getByRole("button", { name: "Reportar" }) }).last();
            await reportar(page, comentario);
        }
    });

    const publicacion = await bd().publicacion.findFirstOrThrow({ where: { contenido: PUBLICACION } });
    const comentario1 = await bd().comentarioPublicacion.findFirstOrThrow({ where: { contenido: COMENTARIO_1 } });
    const comentario2 = await bd().comentarioPublicacion.findFirstOrThrow({ where: { contenido: COMENTARIO_2 } });
    const reportePublicacion = await reporteDe({ publicacionId: publicacion.id });

    await paso(page, "El admin tiene el aviso en la campana y «Moderación» en su menú", async () => {
        await context.clearCookies();
        await entrarAdmin(page);
        await completarNombreAdminSiHaceFalta(page);
        const admin = await usuarioPorCorreo("admin@utchetumal.edu.mx");
        expect(await bd().notificacion.count({
            where: { usuarioId: admin.id, titulo: "Reporte nuevo en la comunidad", enlace: `/admin/moderacion?reporte=${reportePublicacion.id}` },
        })).toBe(1);
        await expect(page.getByRole("link", { name: /Moderación/ })).toBeVisible();
    });

    await paso(page, "Oculta la publicación de Ana: el caso dice quién es la autora", async () => {
        await page.goto(`/admin/moderacion?reporte=${reportePublicacion.id}`);
        await expect(page.getByRole("region", { name: "Caso" }).getByText("Ana Chi", { exact: true })).toBeVisible();
        await aplicarMedida(page, reportePublicacion.id, /Ocultar contenido/, "Publicación reportada por spam", "Listo: el contenido ya no se ve en la comunidad.");
        expect(await bd().publicacion.findUniqueOrThrow({ where: { id: publicacion.id } })).toMatchObject({ ocultaPorModeracion: true });
    });

    await paso(page, "Advierte a Beto por su primer comentario: le llegan el aviso y el correo", async () => {
        const desde = await ultimoCorreoId();
        const reporte = await reporteDe({ comentarioId: comentario1.id });
        await aplicarMedida(page, reporte.id, /Enviar advertencia/, "Mantén un trato respetuoso", "Listo: se le envió la advertencia al autor.");
        const usuario = await usuarioPorCorreo(beto.correo);
        expect(await bd().notificacion.count({ where: { usuarioId: usuario.id, titulo: "Advertencia de la administración de Joby" } })).toBe(1);
        const correo = await esperarCorreo(beto.correo, desde, (c) => c.asunto.includes("Advertencia"));
        expect(correo.texto).toContain("Mantén un trato respetuoso");
    });

    await paso(page, "Suspende a Beto por el segundo: como estudiante, su cuenta se desactiva", async () => {
        const reporte = await reporteDe({ comentarioId: comentario2.id });
        await page.goto(`/admin/moderacion?reporte=${reporte.id}`);
        await expect(page.getByText(/Desactiva la cuenta del estudiante, como desde su ficha/)).toBeVisible();
        await aplicarMedida(page, reporte.id, /Suspender cuenta/, "Spam repetido después de la advertencia", "Listo: se suspendió la cuenta del autor.");
        expect(await usuarioPorCorreo(beto.correo)).toMatchObject({ estadoCuenta: "DESACTIVADA" });
    });

    await paso(page, "Ana ya no ve su publicación oculta y la app muestra la comunidad en beta", async () => {
        await entrarComo(context, ana.correo);
        await page.goto("/comunidad");
        await expect(page.getByText(PUBLICACION)).toHaveCount(0);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto("/m/comunidad");
        await expect(page.getByText(/está en beta: la estamos probando/)).toBeVisible();
    });
});
