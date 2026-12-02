import { test, expect, paso } from "./apoyo/fixtures";
import {
    abrirVacante, aprobarEmpresa, claves, completarNombreAdminSiHaceFalta, completarPerfilAlumno, completarPerfilEmpresa,
    correoAlumnoNuevo, correoEmpresaNuevo, crearVacante, decidir, entrarAdmin, enviarSolicitud, iniciarSesionYEsperar,
    matriculaNueva, postularse, registrarAlumno, registrarEmpresa, rfcNuevo, tarjetaVacante, abrirFichaEmpresa,
    type DatosVacante,
} from "./apoyo/acciones";
import { bd, correrTareaDiaria, empresaPorCorreo, moverFechaLimite, mostrarBD, pasarGracia, usuarioPorCorreo } from "./apoyo/bd";
import { mostrarCorreos, ultimoCorreoId } from "./apoyo/correo";

// Flujo principal de punta a punta: una empresa nueva, aprobada por la escuela, publica 5 vacantes; un estudiante
// nuevo se postula a todas y cada vacante termina de una forma distinta. Los escenarios van en orden y comparten datos.

test.describe.configure({ mode: "serial" });

// Datos únicos en cada corrida: la base de prueba no se borra entre corridas
const marca = Math.random().toString(36).slice(2, 6).toUpperCase();
const empresa = { correo: correoEmpresaNuevo(), rfc: rfcNuevo(), nombre: `Cocina Maya ${marca}` };
const alumno = { correo: correoAlumnoNuevo(), matricula: matriculaNueva() };

const VACANTES: Record<"A" | "B" | "C" | "D" | "E", DatosVacante> = {
    A: { titulo: "Ayudante de cocina (estadía)", tipo: "Estadía Profesional", modalidad: "Presencial", min: 4500, max: 6000,
        descripcion: "Apoyo en la preparación de platillos yucatecos y control de inventario. Ideal para estadía de Gastronomía.", habilidades: ["Cocina regional"] },
    B: { titulo: "Mesero/a de medio tiempo", tipo: "Medio Tiempo", modalidad: "Presencial", min: 3500, max: 4500,
        descripcion: "Atención a comensales en turno vespertino, toma de órdenes y cobro.", habilidades: ["Atención al cliente"] },
    C: { titulo: "Auxiliar administrativo", tipo: "Tiempo Completo", modalidad: "Híbrido", min: 8000, max: 10000,
        descripcion: "Captura de facturas, control de proveedores y apoyo en nómina.", habilidades: ["Excel"] },
    D: { titulo: "Community manager", tipo: "Medio Tiempo", modalidad: "Remoto", min: 4000, max: 5500,
        descripcion: "Redes sociales del restaurante, fotografía de platillos y respuesta a clientes.", habilidades: ["Redes sociales"] },
    E: { titulo: "Repostero/a", tipo: "Tiempo Completo", modalidad: "Presencial", min: 7000, max: 9000,
        descripcion: "Elaboración de postres tradicionales y pan dulce para el menú diario.", habilidades: ["Repostería"] },
};

async function postulacionesDelAlumno() {
    const usuario = await usuarioPorCorreo(alumno.correo);
    const filas = await bd().postulacion.findMany({
        where: { estudianteId: usuario.estudiante!.id },
        include: { vacante: { select: { titulo: true, estatus: true } } },
        orderBy: { id: "asc" },
    });
    return filas.map((p) => ({ vacante: p.vacante.titulo, vacante_estatus: p.vacante.estatus, postulacion: p.estatus, motivo: p.motivoResolucion }));
}

async function vacantesDeLaEmpresa() {
    const e = await empresaPorCorreo(empresa.correo);
    const filas = await bd().vacante.findMany({ where: { empresaId: e.id }, orderBy: { id: "asc" } });
    return filas.map((v) => ({ titulo: v.titulo, estatus: v.estatus, tipo: v.tipo_contrato, modalidad: v.modalidad, fecha_limite: v.fecha_limite }));
}

test("01 · La empresa se registra, completa su perfil y la aprueba el admin", async ({ page, context }) => {
    const desde = await ultimoCorreoId();
    await paso(page, "Empresa: registro y código de verificación", () => registrarEmpresa(page, empresa));
    await paso(page, "Empresa: datos legales, constancia, logo y primera foto (HZ-115)", () => completarPerfilEmpresa(page, "Cocina Maya del Caribe S.A. de C.V."));
    await paso(page, "Empresa: enviar la solicitud de revisión", () => enviarSolicitud(page));
    await context.clearCookies();
    // Para probar siempre el primer ingreso del superadmin (HZ-116), se le quita el nombre como lo crea el script
    await bd().admin.updateMany({ where: { usuario: { correo: "admin@utchetumal.edu.mx" } }, data: { nombre: "", apellidoPaterno: "" } });
    await paso(page, "Admin: entrar y completar su nombre la primera vez (HZ-116)", async () => {
        await entrarAdmin(page);
        await completarNombreAdminSiHaceFalta(page);
    });
    await paso(page, "Admin: validar la constancia y aprobar la empresa", () => aprobarEmpresa(page, empresa.rfc));
    // DEC-092: la constancia validada se conserva, con su huella, y se ve en la ficha con su fecha
    await paso(page, "Admin: la constancia validada se conserva y se puede descargar", async () => {
        await page.getByRole("button", { name: "2 Docs Legales" }).click();
        await page.getByText("Última constancia validada").waitFor();
        await page.getByRole("link", { name: /Descargar la validada/ }).waitFor();
    });
    const e = await empresaPorCorreo(empresa.correo);
    expect(e.estatus_verificacion).toBe("APROBADA");
    expect(e.fotos_empresa).toHaveLength(1);
    const constancia = await bd().documentoVerificacionEmpresa.findUniqueOrThrow({ where: { empresaId: e.id } });
    expect(constancia).toMatchObject({ resultado: "VALIDADA", archivoBase64: null });
    expect(constancia.validadaBase64).not.toBeNull();
    expect(constancia.validadaSha256).toMatch(/^[0-9a-f]{64}$/);
    await mostrarBD("Empresa", [{
        nombre: e.nombre_comercial, rfc: e.rfc, estatus: e.estatus_verificacion, fotos: e.fotos_empresa.length, aprobada: e.primeraAprobacionAt,
        constancia: constancia.resultado, huella: constancia.validadaSha256?.slice(0, 12),
    }]);
    const enviados = await mostrarCorreos(desde);
    expect(enviados.map((c) => c.asunto)).toEqual(expect.arrayContaining([expect.stringMatching(/código de verificación/i), expect.stringMatching(/Cuenta Aprobada/)]));
});

test("02 · La empresa aprobada publica 5 vacantes", async ({ page }) => {
    await paso(page, "Empresa: entrar", () => iniciarSesionYEsperar(page, { correo: empresa.correo, clave: claves().prueba, tipo: "empresa" }));
    for (const [clave, v] of Object.entries(VACANTES)) {
        await paso(page, `Empresa: publicar la vacante ${clave} (${v.titulo})`, () => crearVacante(page, v));
    }
    const vacantes = await vacantesDeLaEmpresa();
    expect(vacantes.map((v) => v.estatus)).toEqual(["ABIERTA", "ABIERTA", "ABIERTA", "ABIERTA", "ABIERTA"]);
    await mostrarBD("Vacantes", vacantes);
});

test("03 · El estudiante se registra, completa su perfil y lo edita", async ({ page }) => {
    await paso(page, "Estudiante: registro con correo institucional y código", () => registrarAlumno(page, alumno));
    await paso(page, "Estudiante: ubicación, biografía, habilidades y CV", () => completarPerfilAlumno(page));
    await paso(page, "Estudiante: editar la biografía y la reubicación", async () => {
        await page.goto("/perfil/editar/paso-1");
        await page.locator("select").filter({ hasText: "No me mudo" }).selectOption({ label: "Nivel Estatal (Cualquier municipio de mi estado)" });
        await page.getByRole("textbox", { name: /Cuéntale a las empresas/ }).fill("Estudio Gastronomía (5º cuatrimestre) y tengo experiencia como ayudante de cocina.");
        await page.getByRole("button", { name: "Guardar y Continuar" }).click();
        await page.waitForURL(/paso-2/);
    });
    const u = await usuarioPorCorreo(alumno.correo);
    const est = await bd().estudiante.findUniqueOrThrow({ where: { id: u.estudiante!.id } });
    expect(est.bio).toContain("5º cuatrimestre");
    await mostrarBD("Estudiante", [{ matricula: est.matricula, bio: est.bio, municipio: est.municipio, cv: est.cvArchivoId ? "sí" : "no" }]);
});

test("04 · El estudiante se postula a las 5 vacantes; cancela una y la reactiva", async ({ page, context }) => {
    await context.clearCookies();
    await paso(page, "Estudiante: entrar", () => iniciarSesionYEsperar(page, { correo: alumno.correo, clave: claves().prueba }));
    for (const [clave, v] of Object.entries(VACANTES)) {
        await paso(page, `Estudiante: postularse a ${clave} (${v.titulo})`, async () => {
            await abrirVacante(page, v.titulo, marca);
            await postularse(page);
        });
    }
    await paso(page, "Estudiante: cancelar la postulación a «Repostero/a» dentro de los 5 minutos", async () => {
        await page.goto("/mis-postulaciones");
        const tarjeta = page.locator("div").filter({ has: page.getByRole("heading", { name: "Repostero/a" }) }).filter({ has: page.getByRole("button", { name: "Cancelar Envío" }) }).last();
        await tarjeta.getByRole("button", { name: "Cancelar Envío" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar Postulación" }).click();
        await page.getByRole("link", { name: "Canceladas 1" }).waitFor();
    });
    await paso(page, "Estudiante: reactivarla", async () => {
        await page.getByRole("button", { name: "Reactivar" }).click();
        await page.getByRole("link", { name: "Canceladas 0" }).waitFor();
    });
    const filas = await postulacionesDelAlumno();
    expect(filas.map((f) => f.postulacion)).toEqual(["ENVIADA", "ENVIADA", "ENVIADA", "ENVIADA", "ENVIADA"]);
    await mostrarBD("Postulaciones", filas);
});

test("05 · La empresa ve al candidato, lo pasa a «En revisión» y lo selecciona", async ({ page }) => {
    await pasarGracia(alumno.correo);
    await paso(page, "Empresa: entrar (ya pasaron los 5 minutos de gracia)", () => iniciarSesionYEsperar(page, { correo: empresa.correo, clave: claves().prueba, tipo: "empresa" }));
    await paso(page, "Empresa: candidatos de «Ayudante de cocina»", async () => {
        await page.goto("/empresa/vacantes");
        const tarjeta = page.locator("div").filter({ has: page.getByRole("heading", { name: VACANTES.A.titulo }) }).filter({ has: page.getByRole("link", { name: "Candidatos" }) }).last();
        await tarjeta.getByRole("link", { name: "Candidatos" }).click();
        await page.waitForURL(/candidatos/);
    });
    await paso(page, "Empresa: abrir el expediente (pasa a «Vista»)", async () => {
        await page.getByRole("link", { name: "Ver", exact: true }).first().click();
        await page.waitForURL(/perfil-estudiante-snapshot/);
        await page.getByText("Estado de la Candidatura").waitFor();
    });
    await paso(page, "Empresa: pasarlo a «En revisión» con mensaje", async () => {
        await decidir(page, "En Revisión", "Gracias por postularte. Revisaremos tu perfil esta semana.");
        await page.getByText("Candidatura actualizada: En Revisión.").waitFor();
    });
    await paso(page, "Empresa: seleccionarlo; ahora ve su correo y teléfono", async () => {
        await decidir(page, "Seleccionar", "¡Felicidades! Te esperamos el lunes a las 9:00.");
        await page.getByRole("region", { name: "Contacto del seleccionado" }).waitFor();
    });
    const filas = await postulacionesDelAlumno();
    expect(filas[0]).toMatchObject({ vacante: VACANTES.A.titulo, postulacion: "ACEPTADA" });
    await mostrarBD("Postulaciones", filas);
});

test("06 · La empresa cierra una vacante con un candidato pendiente", async ({ page }) => {
    const desde = await ultimoCorreoId();
    await paso(page, "Empresa: entrar", () => iniciarSesionYEsperar(page, { correo: empresa.correo, clave: claves().prueba, tipo: "empresa" }));
    await paso(page, "Empresa: cerrar «Mesero/a de medio tiempo»", async () => {
        await page.goto("/empresa/vacantes");
        await tarjetaVacante(page, VACANTES.B.titulo).getByRole("button", { name: "Ver detalles" }).click();
        await page.getByRole("button", { name: "Cerrar vacante" }).click();
        await page.getByRole("alertdialog", { name: "Cerrar vacante" }).getByRole("button", { name: "Sí, cerrar vacante" }).click();
        await page.getByRole("link", { name: "Cerradas" }).click();
        await page.getByRole("heading", { name: VACANTES.B.titulo }).waitFor();
    });
    const filas = await postulacionesDelAlumno();
    expect(filas[1]).toMatchObject({ vacante_estatus: "CERRADA", postulacion: "RECHAZADA", motivo: "CANCELADA_EMPRESA" });
    await mostrarBD("Postulaciones", filas);
    await mostrarCorreos(desde);
});

test("07 · Una vacante vence y, 30 días después, su candidato recibe respuesta automática", async ({ page, context }) => {
    await paso(page, "Empresa: entrar", () => iniciarSesionYEsperar(page, { correo: empresa.correo, clave: claves().prueba, tipo: "empresa" }));
    await paso(page, "(atajo de tiempo) la fecha límite fue ayer; corre la tarea diaria", async () => {
        await moverFechaLimite(VACANTES.C.titulo, empresa.correo, 1);
        const r = await correrTareaDiaria();
        expect(r.trabajos.vacantesVencidas.procesados).toBeGreaterThanOrEqual(1);
    });
    await paso(page, "Empresa: la vacante aparece en «Vencidas»", async () => {
        await page.goto("/empresa/vacantes");
        await page.getByRole("link", { name: "Vencidas" }).click();
        await page.getByRole("heading", { name: VACANTES.C.titulo }).waitFor();
    });
    await context.clearCookies();
    await paso(page, "Estudiante: ya no la encuentra en la búsqueda", async () => {
        await iniciarSesionYEsperar(page, { correo: alumno.correo, clave: claves().prueba });
        await page.goto(`/vacantes?q=${encodeURIComponent(marca)}`);
        await page.getByText(VACANTES.E.titulo).first().waitFor();
        await expect(page.getByRole("heading", { name: VACANTES.C.titulo, exact: true })).toHaveCount(0);
    });
    const desde = await ultimoCorreoId();
    await paso(page, "(atajo de tiempo) pasan 30 días sin respuesta; corre la tarea diaria", async () => {
        await moverFechaLimite(VACANTES.C.titulo, empresa.correo, 30);
        await correrTareaDiaria();
    });
    await paso(page, "Estudiante: su postulación dice «No seleccionada»", async () => {
        await page.goto("/mis-postulaciones");
        await page.locator("div").filter({ has: page.getByRole("heading", { name: VACANTES.C.titulo }) }).filter({ hasText: "No seleccionada" }).last().waitFor();
    });
    const filas = await postulacionesDelAlumno();
    expect(filas[2]).toMatchObject({ vacante_estatus: "VENCIDA", postulacion: "RECHAZADA", motivo: "SIN_RESPUESTA_EMPRESA" });
    await mostrarBD("Postulaciones", filas);
    await mostrarCorreos(desde);
});

test("08 · El admin retira una vacante con motivo", async ({ page }) => {
    const desde = await ultimoCorreoId();
    await paso(page, "Admin: entrar", async () => { await entrarAdmin(page); await completarNombreAdminSiHaceFalta(page); });
    await paso(page, "Admin: retirar «Community manager»", async () => {
        await page.goto("/admin/vacantes");
        await page.getByRole("row", { name: new RegExp(`^${VACANTES.D.titulo} .*${empresa.nombre} .*Abierta`) }).getByRole("button", { name: "Retirar" }).click();
        const d = page.getByRole("dialog", { name: "Retirar vacante" });
        await d.getByRole("textbox", { name: /Motivo/ }).fill("La vacante pide trabajar de noche sin pago de horas extra.");
        await d.getByRole("button", { name: "Sí, retirar" }).click();
        await d.waitFor({ state: "hidden" });
        await page.getByRole("row", { name: new RegExp(`^${VACANTES.D.titulo} .*${empresa.nombre} .*Cerrada`) }).waitFor();
    });
    const filas = await postulacionesDelAlumno();
    expect(filas[3]).toMatchObject({ vacante_estatus: "CERRADA", postulacion: "RECHAZADA", motivo: "RETIRADA_ESCUELA" });
    await mostrarBD("Postulaciones", filas);
    const enviados = await mostrarCorreos(desde);
    expect(enviados.some((c) => c.para === empresa.correo && /retiró tu vacante/.test(c.asunto))).toBe(true);
});

test("09 · El admin suspende a la empresa, levanta la suspensión y la da de baja", async ({ page }) => {
    await paso(page, "Admin: entrar y abrir la ficha de la empresa", async () => {
        await entrarAdmin(page);
        await completarNombreAdminSiHaceFalta(page);
        await abrirFichaEmpresa(page, empresa.rfc);
    });
    // DEC-091: suspender, levantar la suspensión y desactivar están juntos en «Sanciones»
    const sanciones = page.getByRole("region", { name: "Sanciones" });
    await paso(page, "Admin: suspender (sus vacantes abiertas se pausan)", async () => {
        await sanciones.getByRole("button", { name: "Suspender", exact: true }).click();
        const d = page.getByRole("dialog", { name: "Suspender empresa" });
        await d.getByRole("textbox", { name: /Motivo/ }).fill("Quejas de estudiantes por cambios de horario sin aviso.");
        await d.getByRole("button", { name: "Sí, suspender" }).click();
        await d.waitFor({ state: "hidden" });
        await page.getByText("SUSPENDIDA", { exact: true }).first().waitFor();
    });
    expect((await vacantesDeLaEmpresa()).find((v) => v.titulo === VACANTES.E.titulo)?.estatus).toBe("PAUSADA");
    await mostrarBD("Vacantes con la empresa suspendida", await vacantesDeLaEmpresa());
    await paso(page, "Admin: levantar la suspensión", async () => {
        await sanciones.getByRole("button", { name: "Levantar suspensión" }).click();
        const d = page.getByRole("dialog", { name: "Levantar la suspensión" });
        await d.getByRole("textbox", { name: /Motivo/ }).fill("La empresa se comprometió a respetar los horarios publicados.");
        await d.getByRole("button", { name: "Sí, levantar la suspensión" }).click();
        await d.waitFor({ state: "hidden" });
        await page.getByText("APROBADA", { exact: true }).first().waitFor();
    });
    await paso(page, "Admin: desactivar la cuenta (darla de baja)", async () => {
        await sanciones.getByRole("button", { name: "Desactivar cuenta" }).click();
        const d = page.getByRole("dialog", { name: "Desactivar cuenta" });
        await d.getByRole("textbox", { name: /Motivo/ }).fill("La empresa pidió darse de baja por cierre del negocio.");
        await d.getByRole("button", { name: "Sí, desactivar" }).click();
        await d.waitFor({ state: "hidden" });
        await page.getByText("Desactivada", { exact: true }).first().waitFor();
    });
    const vacantes = await vacantesDeLaEmpresa();
    expect(vacantes.every((v) => v.estatus === "CERRADA")).toBe(true);
    const filas = await postulacionesDelAlumno();
    expect(filas[4]).toMatchObject({ vacante: VACANTES.E.titulo, postulacion: "RECHAZADA", motivo: "EMPRESA_DESACTIVADA" });
    expect(filas[0].postulacion).toBe("ACEPTADA");
    await mostrarBD("Vacantes", vacantes);
    await mostrarBD("Postulaciones", filas);
});

test.describe("10 · Lo que ve cada quien al final", () => {
    test.use({ erroresPermitidos: [] });
    test("la empresa dada de baja ya no entra y el estudiante tiene todas sus respuestas", async ({ page, context }) => {
        await paso(page, "Empresa dada de baja: intenta entrar", async () => {
            await page.goto("/login?tipo=empresa");
            await page.getByRole("textbox", { name: "Correo Electrónico de la Empresa" }).fill(empresa.correo);
            await page.getByRole("textbox", { name: "Contraseña" }).fill(claves().prueba);
            await page.getByRole("button", { name: "Ingresar como Empresa" }).click();
            await page.getByText(/Tu cuenta está desactivada/).first().waitFor();
        });
        await context.clearCookies();
        await paso(page, "Estudiante: sus avisos", async () => {
            await iniciarSesionYEsperar(page, { correo: alumno.correo, clave: claves().prueba });
            await page.goto("/notificaciones");
            await page.getByText("La vacante se cerró").first().waitFor();
        });
        await paso(page, "Estudiante: 1 seleccionada y 4 no seleccionadas", async () => {
            await page.goto("/mis-postulaciones");
            await page.getByRole("link", { name: "Seleccionadas 1" }).waitFor();
            await page.getByRole("link", { name: "No seleccionadas 4" }).waitFor();
        });
        await paso(page, "Estudiante: las vacantes de la empresa ya no aparecen", async () => {
            await page.goto(`/vacantes?q=${encodeURIComponent(empresa.nombre)}`);
            await page.getByText("No hay vacantes con esos filtros.").waitFor();
        });
        await mostrarBD("Postulaciones al final", await postulacionesDelAlumno());
    });
});
