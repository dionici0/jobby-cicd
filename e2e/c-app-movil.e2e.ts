import { test, expect, paso } from "./apoyo/fixtures";
import { completarPerfilAlumno, correoAlumnoNuevo, matriculaNueva, registrarAlumno } from "./apoyo/acciones";
import { bd, usuarioPorCorreo } from "./apoyo/bd";

// DEC-095: la app (/m) deja ver vacantes y postularse con las mismas reglas que la web; «Mis postulaciones» muestra la
// gracia de 5 minutos para cancelar o reactivar (RN-POS-04). Usa la vacante de estadía del seed de TechSolutions.

const VACANTE = "Estadía en Soporte de Sistemas";

test("M1 · DEC-095 RN-POS-04 RN-POS-16 en la app el estudiante encuentra una vacante, se postula y la cancela y reactiva dentro de los 5 minutos", async ({ page }) => {
    const alumno = { correo: correoAlumnoNuevo(), matricula: matriculaNueva() };
    await paso(page, "Estudiante con el perfil completo", async () => {
        await registrarAlumno(page, alumno);
        await completarPerfilAlumno(page);
    });
    await page.setViewportSize({ width: 390, height: 844 });

    await paso(page, "La app abre en Vacantes; con la comunidad en beta y el chat apagado, la barra tiene cinco pestañas", async () => {
        await page.goto("/m/vacantes");
        const barra = page.getByRole("navigation", { name: "Navegación principal" });
        await expect(barra.getByRole("link")).toHaveText(["Vacantes", "Postulaciones", /^BetaComunidad$/, "Perfil", "Config"]);
        await expect(barra.getByRole("link", { name: "Comunidad (beta)" })).toBeVisible();
    });

    await paso(page, "Busca «Soporte» y abre la vacante", async () => {
        await page.getByRole("searchbox", { name: /Buscar por puesto/ }).fill("Soporte");
        await page.waitForURL(/q=Soporte/);
        await page.getByRole("link").filter({ hasText: VACANTE }).first().click();
        await expect(page.getByRole("heading", { name: VACANTE })).toBeVisible();
    });

    await paso(page, "Se postula con el mismo modal de la web: confirma los trámites de estadía y usa el CV de su perfil", async () => {
        await page.getByRole("button", { name: "Postularme ahora" }).click();
        const modal = page.getByRole("dialog", { name: "Postularse a Vacante" });
        await modal.getByRole("checkbox", { name: /trámites de estadía/ }).check();
        await modal.getByRole("button", { name: /Usar mi CV del perfil/ }).click();
        await modal.getByRole("button", { name: "Confirmar y Enviar Postulación" }).click();
        await page.waitForURL(/\/m\/postulaciones\/enviada/);
        await expect(page.getByRole("heading", { name: "¡Postulación enviada!" })).toBeVisible();
    });

    await paso(page, "En Mis postulaciones la abre: «Enviada» y la cuenta regresiva de los 5 minutos", async () => {
        await page.getByRole("link", { name: "Ver mis postulaciones" }).click();
        await page.getByRole("link").filter({ hasText: VACANTE }).first().click();
        await expect(page.getByText("Enviada", { exact: true })).toBeVisible();
        await expect(page.getByLabel("Tiempo restante")).toHaveText(/^0[0-4]:\d{2}$/);
    });

    await paso(page, "La cancela y, todavía dentro de la gracia, la reactiva", async () => {
        await page.getByRole("button", { name: "Cancelar postulación" }).click();
        await page.getByRole("button", { name: "Sí, cancelar" }).click();
        await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();
        await page.getByRole("button", { name: "Reactivar postulación" }).click();
        await expect(page.getByText("Enviada", { exact: true })).toBeVisible();
    });

    const usuario = await usuarioPorCorreo(alumno.correo);
    const postulacion = await bd().postulacion.findFirstOrThrow({
        where: { estudianteId: usuario.estudiante!.id, vacante: { titulo: VACANTE } },
        include: { eventos: { orderBy: { secuencia: "asc" } } },
    });
    expect(postulacion.estatus).toBe("ENVIADA");
    expect(postulacion.eventos.map((e) => e.estatusNuevo)).toEqual(["ENVIADA", "CANCELADA", "ENVIADA"]);
});
