import { test, expect, paso } from "./apoyo/fixtures";
import {
    avisoDeError, claves, completarPerfilAlumno, correoAlumnoNuevo, correoEmpresaNuevo, escribirCodigo,
    iniciarSesion, iniciarSesionYEsperar, llenarRegistroAlumno, llenarRegistroEmpresa, matriculaNueva, registrarAlumno, rfcNuevo,
} from "./apoyo/acciones";
import { bd, correrTareaDiaria, mostrarBD, usuarioPorCorreo } from "./apoyo/bd";
import { codigoDe, esperarCorreo, mostrarCorreos, ultimoCorreoId } from "./apoyo/correo";

// Bloque A · Registro y acceso (spec 01-cuentas: RN-CTA-01 a RN-CTA-18). Cada prueba crea sus propios datos.

const alumnoNuevo = () => ({ correo: correoAlumnoNuevo(), matricula: matriculaNueva() });

async function cuenta(correo: string) {
    const u = await bd().user.findUnique({ where: { correo }, include: { estudiante: { select: { matricula: true } } } });
    return u ? [{ correo: u.correo, estado: u.estadoCuenta, verificada: u.verifiedAt, intentos_codigo: u.intentos_otp_fallidos, matricula: u.estudiante?.matricula }] : [];
}

test.describe("A1-A3 · Quién se puede registrar", () => {
    test("A2 · RN-CTA-01 un estudiante no se registra con un correo que no es @utchetumal.edu.mx", async ({ page }) => {
        await paso(page, "Registro de estudiante con un correo de Gmail", async () => {
            await page.goto("/registro");
            await page.getByRole("textbox", { name: "Correo Institucional UT Chetumal *" }).fill("luis.chi@gmail.com");
            await page.getByRole("textbox", { name: "Contraseña *", exact: true }).fill(claves().prueba);
            await page.getByRole("textbox", { name: "Confirmar contraseña *" }).fill(claves().prueba);
            await page.getByRole("button", { name: "Continuar" }).click();
        });
        await paso(page, "No avanza y pide el correo institucional", async () => {
            await expect(page.getByText(/correo institucional|@utchetumal\.edu\.mx/i).filter({ hasText: /debe|usar|termin/i }).first()).toBeVisible();
            await expect(page.getByRole("heading", { name: "Identidad Estudiantil" })).toHaveCount(0);
        });
        expect(await cuenta("luis.chi@gmail.com")).toEqual([]);
    });

    test("A3 · RN-CTA-02 una empresa se registra con un correo de Gmail", async ({ page }) => {
        const correo = `rh.${Date.now().toString(36)}@gmail.com`;
        await paso(page, "Registro de empresa con un correo de Gmail", () => llenarRegistroEmpresa(page, { correo, rfc: rfcNuevo(), nombre: "Taquería Gmail" }));
        await paso(page, "Llega a la pantalla del código", () => page.waitForURL(/verificar-correo/));
        await mostrarBD("Cuenta", await cuenta(correo));
        expect((await cuenta(correo))[0]).toMatchObject({ estado: "PENDIENTE" });
    });
});

test.describe("A4 · Datos repetidos en el registro", () => {
    test("A4a · RN-CTA-07 un correo ya verificado no se registra otra vez", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Primer registro, verificado", () => registrarAlumno(page, alumno));
        await context.clearCookies();
        await paso(page, "Otro registro con el mismo correo", async () => {
            await page.goto("/registro");
            await page.getByRole("textbox", { name: "Correo Institucional UT Chetumal *" }).fill(alumno.correo);
            await page.getByRole("textbox", { name: "Contraseña *", exact: true }).fill(claves().prueba);
            await page.getByRole("textbox", { name: "Confirmar contraseña *" }).fill(claves().prueba);
            await page.getByRole("button", { name: "Continuar" }).click();
        });
        await paso(page, "Dice que el correo ya está registrado", async () => {
            await expect(page.getByText(/ya está registrado/).first()).toBeVisible();
        });
        expect(await bd().user.count({ where: { correo: alumno.correo } })).toBe(1);
    });

    test("A4b · RN-CTA-07 una matrícula de otro estudiante verificado no se repite", async ({ page, context }) => {
        const primero = alumnoNuevo();
        await paso(page, "Primer estudiante, verificado", () => registrarAlumno(page, primero));
        await context.clearCookies();
        const segundo = { correo: correoAlumnoNuevo(), matricula: primero.matricula };
        await paso(page, "Otro estudiante con la misma matrícula", () => llenarRegistroAlumno(page, segundo));
        await paso(page, "Dice que la matrícula ya está registrada", async () => {
            await expect(avisoDeError(page)).toContainText("matrícula ya está registrada");
        });
        expect(await cuenta(segundo.correo)).toEqual([]);
    });

    test("A4c · RN-CTA-07 un RFC de otra empresa no se repite", async ({ page }) => {
        const tech = await usuarioPorCorreo("contacto@techsolutions.com");
        const correo = correoEmpresaNuevo();
        await paso(page, "Registro de empresa con el RFC de TechSolutions", () => llenarRegistroEmpresa(page, { correo, rfc: tech.empresa!.rfc!, nombre: "Otra Empresa" }));
        await paso(page, "Dice que el RFC ya está registrado", async () => {
            await expect(avisoDeError(page)).toContainText("Este RFC ya está registrado por otra empresa.");
        });
        expect(await cuenta(correo)).toEqual([]);
    });

    test("A4d · RN-CTA-06 la matrícula de un registro pendiente: espera mientras su código sirva; vencido, se libera", async ({ page, context }) => {
        const pendiente = alumnoNuevo();
        await paso(page, "Un registro que no se verifica", async () => {
            await llenarRegistroAlumno(page, pendiente);
            await page.waitForURL(/verificar-correo/);
        });
        await context.clearCookies();
        const nuevo = { correo: correoAlumnoNuevo(), matricula: pendiente.matricula };
        await paso(page, "Otro registro con la misma matrícula, con el código del primero vigente", () => llenarRegistroAlumno(page, nuevo));
        await paso(page, "No continúa ni muestra el otro correo", async () => {
            await expect(avisoDeError(page)).toContainText("registro pendiente");
            await expect(page.getByText(pendiente.correo)).toHaveCount(0);
        });
        expect(await cuenta(nuevo.correo)).toEqual([]);
        await paso(page, "(atajo de tiempo) vence el código del primero; se intenta de nuevo", async () => {
            await bd().user.update({ where: { correo: pendiente.correo }, data: { otpExpiresAt: new Date(Date.now() - 60_000) } });
            await context.clearCookies();
            await llenarRegistroAlumno(page, nuevo);
            await page.waitForURL(/verificar-correo/);
        });
        expect(await cuenta(pendiente.correo)).toEqual([]);
        await mostrarBD("Cuenta nueva", await cuenta(nuevo.correo));
    });

    test("A4e · RN-CTA-06 HZ-93 el correo de un registro pendiente con otra contraseña no da acceso", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Un registro que no se verifica", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
        await context.clearCookies();
        await paso(page, "Alguien más se registra con ese correo y otra contraseña", async () => {
            await page.goto("/registro");
            await page.getByRole("textbox", { name: "Correo Institucional UT Chetumal *" }).fill(alumno.correo);
            await page.getByRole("textbox", { name: "Contraseña *", exact: true }).fill("Otra-Clave-123!");
            await page.getByRole("textbox", { name: "Confirmar contraseña *" }).fill("Otra-Clave-123!");
            await page.getByRole("button", { name: "Continuar" }).click();
        });
        await paso(page, "Dice que el correo ya está registrado y no abre su pantalla del código", async () => {
            await expect(page.getByText(/ya está registrado/).first()).toBeVisible();
            await expect(page).not.toHaveURL(/verificar-correo/);
        });
    });
});

test.describe("A5 · El código de verificación", () => {
    test("A5a · RN-CTA-04 un código equivocado avisa los intentos; al quinto deja de servir", async ({ page }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Registro sin verificar", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
        const bueno = await codigoDe(alumno.correo);
        const malo = bueno === "000000" ? "111111" : "000000";
        for (let i = 1; i <= 4; i++) {
            await paso(page, `Código equivocado, intento ${i}`, async () => {
                await escribirCodigo(page, malo);
                // «Te quedan 4 intentos» … «Te queda 1 intento»
                await expect(avisoDeError(page)).toContainText(new RegExp(`Te (queda|quedan) ${5 - i} intento`));
                await page.locator("[data-sonner-toast]").first().waitFor({ state: "detached" }).catch(() => {});
            });
        }
        await paso(page, "Quinto intento equivocado: el código deja de servir", async () => {
            await escribirCodigo(page, malo);
            await expect(avisoDeError(page)).toContainText("dejó de servir");
        });
        await paso(page, "Ni el código correcto sirve ya", async () => {
            await page.locator("[data-sonner-toast]").first().waitFor({ state: "detached" }).catch(() => {});
            await escribirCodigo(page, bueno);
            await expect(avisoDeError(page)).toBeVisible();
            await expect(page).toHaveURL(/verificar-correo/);
        });
        await mostrarBD("Cuenta", await cuenta(alumno.correo));
        expect((await cuenta(alumno.correo))[0]).toMatchObject({ estado: "PENDIENTE", verificada: null });
    });

    test("A5b · RN-CTA-04 un código vencido no verifica la cuenta", async ({ page }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Registro sin verificar", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
        const codigo = await codigoDe(alumno.correo);
        await bd().user.update({ where: { correo: alumno.correo }, data: { otpExpiresAt: new Date(Date.now() - 60_000) } });
        await paso(page, "(atajo de tiempo) pasaron 15 minutos; se escribe el código", async () => {
            await escribirCodigo(page, codigo);
            await expect(avisoDeError(page)).toContainText(/expirado|vencido|venció/);
        });
        expect((await cuenta(alumno.correo))[0]).toMatchObject({ verificada: null });
    });

    test("A5c · RN-CTA-04 reenviar el código: espera un minuto; el nuevo sirve y el anterior no", async ({ page }) => {
        test.slow();
        const alumno = alumnoNuevo();
        await paso(page, "Registro sin verificar", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
        const desde = await ultimoCorreoId();
        const anterior = await codigoDe(alumno.correo);
        await paso(page, "El botón de reenviar espera un minuto", async () => {
            await expect(page.getByRole("button", { name: /Reenviar en \d+ segundos/ })).toBeDisabled();
        });
        await paso(page, "Pasado el minuto, se pide otro código", async () => {
            const reenviar = page.getByRole("button", { name: /^Reenviar/ });
            await expect(reenviar).toBeEnabled({ timeout: 75_000 });
            await reenviar.click();
        });
        const correoNuevo = await esperarCorreo(alumno.correo, desde, (c) => /\b\d{6}\b/.test(c.texto) && !c.texto.includes(anterior));
        const nuevo = correoNuevo.texto.match(/\b(\d{6})\b/)![1];
        await paso(page, "El código anterior ya no sirve", async () => {
            await escribirCodigo(page, anterior);
            await expect(avisoDeError(page)).toBeVisible();
            await page.locator("[data-sonner-toast]").first().waitFor({ state: "detached" }).catch(() => {});
        });
        await paso(page, "El código nuevo verifica la cuenta", async () => {
            await escribirCodigo(page, nuevo);
            await page.waitForURL((u) => !u.pathname.startsWith("/verificar-correo"), { timeout: 20_000 });
        });
        await mostrarCorreos(desde);
        expect((await cuenta(alumno.correo))[0]).toMatchObject({ estado: "ACTIVA" });
    });
});

test.describe("A6 · Iniciar sesión", () => {
    test("A6a · RN-CTA-18 una contraseña incorrecta dice «Credenciales incorrectas»", async ({ page }) => {
        await paso(page, "Login de TechSolutions con una contraseña mala", () => iniciarSesion(page, { correo: "contacto@techsolutions.com", clave: "No-Es-La-Clave-1!", tipo: "empresa" }));
        await paso(page, "No entra y no dice si el correo existe", async () => {
            await expect(page.getByText("Credenciales incorrectas.").first()).toBeVisible();
            await expect(page).toHaveURL(/\/login/);
        });
    });

    test("A6b · RN-CTA-08 una empresa en el acceso de estudiante, con su contraseña, recibe el aviso del acceso correcto", async ({ page }) => {
        await paso(page, "TechSolutions entra por el acceso de estudiante", () => iniciarSesion(page, { correo: "contacto@techsolutions.com", clave: claves().empresas }));
        await paso(page, "Le sugiere el acceso de empresa", async () => {
            await expect(page.getByText(/¿Intentaste iniciar sesión como empresa\?/).first()).toBeVisible();
            await expect(page).toHaveURL(/\/login/);
        });
    });

    test("A6c · RN-CTA-08 un estudiante no entra al panel del admin", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Estudiante registrado", () => registrarAlumno(page, alumno));
        await context.clearCookies();
        await paso(page, "Intenta entrar por /admin/login", async () => {
            await page.goto("/admin/login");
            await page.getByRole("textbox", { name: "Correo Institucional" }).fill(alumno.correo);
            await page.getByRole("textbox", { name: "Clave de Seguridad" }).fill(claves().prueba);
            await page.getByRole("button", { name: "Ingresar al Sistema" }).click();
            await page.waitForTimeout(2000);
        });
        await paso(page, "Sigue fuera del panel", async () => {
            await page.goto("/admin");
            await expect(page).not.toHaveURL(/\/admin(\/)?$/);
        });
    });

    test("A6d · RN-CTA-18 10 intentos fallidos hacen esperar 15 minutos a esa cuenta desde esa conexión", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Estudiante registrado", () => registrarAlumno(page, alumno));
        await context.clearCookies();
        for (let i = 1; i <= 10; i++) {
            await test.step(`Intento fallido ${i}`, async () => {
                await iniciarSesion(page, { correo: alumno.correo, clave: `Mala-${i}-Clave!` });
                await expect(page.getByText(/Credenciales incorrectas|Demasiados intentos/).first()).toBeVisible();
            });
        }
        await paso(page, "El intento 11, aun con la contraseña correcta, pide esperar", async () => {
            await iniciarSesion(page, { correo: alumno.correo, clave: claves().prueba });
            await expect(page.getByText(/Demasiados intentos fallidos\. Espera \d+ minutos?/).first()).toBeVisible();
            await expect(page).toHaveURL(/\/login/);
        });
    });
});

test.describe("A7-A9 · Recuperar la contraseña, volver a la vacante y limpieza", () => {
    test("A7 · RN-CTA-14 RN-CTA-17 el enlace de recuperación cambia la contraseña, sirve una vez y cierra las otras sesiones", async ({ page, browser }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Estudiante registrado y con la sesión abierta en esta pestaña", () => registrarAlumno(page, alumno));
        const otro = await browser.newContext({ baseURL: test.info().project.use.baseURL, locale: "es-MX", timezoneId: "America/Cancun" });
        const pagina2 = await otro.newPage();
        const desde = await ultimoCorreoId();
        await paso(page, "Desde otro navegador pide recuperar la contraseña", async () => {
            await pagina2.goto("/recuperar-contrasena");
            await pagina2.getByLabel("Correo Electrónico").fill(alumno.correo);
            await pagina2.getByRole("button", { name: /Enviar|Recuperar|enlace/i }).first().click();
            await expect(pagina2.getByText(/Si el correo está registrado|Solicitud procesada/).first()).toBeVisible();
        });
        const correo = await esperarCorreo(alumno.correo, desde, (c) => /recuperar-contrasena\/confirmar/.test(c.texto));
        const enlace = correo.texto.match(/https?:\/\/\S*recuperar-contrasena\/confirmar\S*/)![0];
        const nueva = `Nueva-${Date.now().toString(36)}-Aa9!`;
        await paso(page, "Abre el enlace y pone una contraseña nueva", async () => {
            await pagina2.goto(enlace);
            await pagina2.getByLabel(/^Nueva Contraseña/).fill(nueva);
            await pagina2.getByLabel(/^Confirmar Nueva Contraseña/).fill(nueva);
            await pagina2.getByRole("button", { name: /Actualizar contraseña/ }).click();
            await expect(pagina2.getByText("Contraseña actualizada").first()).toBeVisible();
        });
        await paso(page, "La sesión que estaba abierta se cerró", async () => {
            // RN-CTA-10: la propia pestaña se va al login cuando su consulta recibe 401; si eso coincide con esta
            // navegación, el navegador aborta una de las dos. Lo que importa es terminar en el login.
            await page.goto("/mis-postulaciones").catch(() => {});
            await expect(page).toHaveURL(/\/login/);
        });
        await paso(page, "El mismo enlace ya no sirve", async () => {
            await pagina2.goto(enlace);
            await pagina2.getByLabel(/^Nueva Contraseña/).fill(`${nueva}x`).catch(() => {});
            await pagina2.getByLabel(/^Confirmar Nueva Contraseña/).fill(`${nueva}x`).catch(() => {});
            await pagina2.getByRole("button", { name: /Actualizar contraseña/ }).click().catch(() => {});
            await expect(pagina2.getByText(/inválido o ya ha sido utilizado|ha expirado/).first()).toBeVisible();
        });
        await paso(page, "Entra con la contraseña nueva", () => iniciarSesionYEsperar(page, { correo: alumno.correo, clave: nueva }));
        await otro.close();
        await mostrarCorreos(desde);
    });

    test("A8 · RN-CTA-16 quien elige una vacante antes de entrar vuelve a ella después del login", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Estudiante con el perfil completo", async () => {
            await registrarAlumno(page, alumno);
            await completarPerfilAlumno(page);
        });
        await context.clearCookies();
        await paso(page, "Sin sesión abre una vacante de TechSolutions y pulsa «Iniciar Sesión para Postularte»", async () => {
            await page.goto("/vacantes?q=Soporte");
            await page.getByRole("article").filter({ hasText: "Estadía en Soporte de Sistemas" }).getByRole("link", { name: "Ver detalle" }).click();
            await page.getByRole("link", { name: /Iniciar Sesión para Postularte/ }).or(page.getByRole("button", { name: /Iniciar Sesión para Postularte/ })).first().click();
            // El login se abre en una ventana encima de la vacante
            await page.getByRole("button", { name: "Ingresar a la plataforma" }).waitFor();
        });
        const urlVacante = page.url();
        await paso(page, "Entra desde esa ventana y sigue en la vacante, lista para postularse", async () => {
            await page.getByPlaceholder("usuario@utchetumal.edu.mx").fill(alumno.correo);
            await page.locator('input[type="password"]').last().fill(claves().prueba);
            await page.getByRole("button", { name: "Ingresar a la plataforma" }).click();
            await expect(page.getByRole("button", { name: "Enviar mi Postulación ahora" })).toBeVisible({ timeout: 20_000 });
            expect(new URL(page.url()).pathname).toBe(new URL(urlVacante).pathname);
        });
    });

    test("A8b · HZ-134 quien cierra el aviso de postular y entra después desde la portada no vuelve a la vacante", async ({ page, context }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Estudiante con el perfil completo", async () => {
            await registrarAlumno(page, alumno);
            await completarPerfilAlumno(page);
        });
        await context.clearCookies();
        await paso(page, "Sin sesión pulsa «Iniciar Sesión para Postularte» en una vacante y cierra la ventana sin entrar", async () => {
            await page.goto("/vacantes?q=Soporte");
            await page.getByRole("article").filter({ hasText: "Estadía en Soporte de Sistemas" }).getByRole("link", { name: "Ver detalle" }).click();
            await page.getByRole("button", { name: /Iniciar Sesión para Postularte/ }).click();
            await page.getByRole("button", { name: "Ingresar a la plataforma" }).waitFor();
            await page.getByRole("button", { name: "Cerrar" }).click();
        });
        await paso(page, "Vuelve a la portada, entra con «Iniciar sesión» y llega a su inicio, no a la vacante", async () => {
            await page.goto("/");
            await iniciarSesionYEsperar(page, { correo: alumno.correo, clave: claves().prueba });
            expect(new URL(page.url()).pathname).toBe("/inicio");
        });
    });

    test("A9 · RN-CTA-05 un registro sin verificar se borra a los 7 días con la tarea diaria", async ({ page }) => {
        const alumno = alumnoNuevo();
        await paso(page, "Registro que nunca se verifica", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
        await mostrarBD("Antes", await cuenta(alumno.correo));
        await paso(page, "(atajo de tiempo) pasan 8 días; corre la tarea diaria", async () => {
            const hace8 = new Date(Date.now() - 8 * 864e5);
            await bd().user.update({ where: { correo: alumno.correo }, data: { ultimo_reenvio_at: hace8, otpExpiresAt: hace8, updatedAt: hace8 } });
            await correrTareaDiaria();
        });
        expect(await cuenta(alumno.correo)).toEqual([]);
        await paso(page, "El correo y la matrícula quedan libres para registrarse otra vez", async () => {
            await llenarRegistroAlumno(page, alumno);
            await page.waitForURL(/verificar-correo/);
        });
    });
});
