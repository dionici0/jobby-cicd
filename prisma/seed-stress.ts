import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { createHash } from "node:crypto";

const prisma = new PrismaClient();

const STRESS_PREFIX = "stress";
const STRESS_CORREO_DOMINIO = "jobystress.invalid";
const SHARED_PASSWORD =
    process.env.SEED_STRESS_PASSWORD ?? "JobyStress2026!";

const KNOWN_DEMO_EMAILS = [
    "contacto@techsolutions.com",
    "reclutamiento@grandriviera.com",
    "rrhh@mecatronicasureste.mx",
    "gerencia@saborcosteno.mx",
    "contacto@negociospeninsulares.com",
];

const TITULOS_VACANTE: Array<{
    titulo: string;
    descripcion: string;
    contrato: "ESTADIA" | "MEDIO_TIEMPO" | "TIEMPO_COMPLETO";
    modalidad: "PRESENCIAL" | "HIBRIDO" | "REMOTO";
}> = [
    { titulo: "Auxiliar administrativo", descripcion: "Apoyo en gestión documental, atención al público y seguimiento de procesos administrativos.", contrato: "MEDIO_TIEMPO", modalidad: "PRESENCIAL" },
    { titulo: "Asistente de operaciones", descripcion: "Coordinación de pedidos, seguimiento de entregas y registro de operaciones en sistemas internos.", contrato: "TIEMPO_COMPLETO", modalidad: "PRESENCIAL" },
    { titulo: "Desarrollador junior", descripcion: "Apoyo en el desarrollo y mantenimiento de aplicaciones web con React, Next.js y bases de datos relacionales.", contrato: "TIEMPO_COMPLETO", modalidad: "HIBRIDO" },
    { titulo: "Practicante de ingeniería", descripcion: "Estadía profesional en mantenimiento eléctrico-electrónico y soporte a proyectos de automatización.", contrato: "ESTADIA", modalidad: "PRESENCIAL" },
    { titulo: "Soporte técnico en campo", descripcion: "Atención a incidencias, instalación y configuración de equipos en sitio del cliente.", contrato: "TIEMPO_COMPLETO", modalidad: "PRESENCIAL" },
    { titulo: "Analista de datos", descripcion: "Construcción de tableros y análisis descriptivo a partir de fuentes de datos internas y externas.", contrato: "TIEMPO_COMPLETO", modalidad: "HIBRIDO" },
    { titulo: "Auxiliar de marketing digital", descripcion: "Apoyo en campañas, contenido y métricas de redes sociales de la empresa.", contrato: "MEDIO_TIEMPO", modalidad: "REMOTO" },
    { titulo: "Cocinero asistente", descripcion: "Apoyo en cocina caliente y fría, mise en place y rotación de turnos en restaurante de servicio completo.", contrato: "ESTADIA", modalidad: "PRESENCIAL" },
    { titulo: "Pasante de gastronomía", descripcion: "Estadía en área de repostería, control de inventarios y montaje de buffet.", contrato: "ESTADIA", modalidad: "PRESENCIAL" },
    { titulo: "Atención al cliente bilingüe", descripcion: "Recepción y seguimiento de solicitudes en español e inglés por canales digitales.", contrato: "MEDIO_TIEMPO", modalidad: "HIBRIDO" },
];

const UBICACIONES = [
    { estado: "Quintana Roo", municipio: "Othón P. Blanco", sede: "Chetumal" },
    { estado: "Quintana Roo", municipio: "Solidaridad", sede: "Playa del Carmen" },
    { estado: "Quintana Roo", municipio: "Benito Juárez", sede: "Cancún" },
    { estado: "Quintana Roo", municipio: "Tulum", sede: "Tulum" },
    { estado: "Quintana Roo", municipio: "Bacalar", sede: "Bacalar" },
    { estado: "Quintana Roo", municipio: "Felipe Carrillo Puerto", sede: "Felipe Carrillo Puerto" },
    { estado: "Quintana Roo", municipio: "Cozumel", sede: "Cozumel" },
];

const HABILIDADES = [
    "Trabajo en equipo", "Comunicación", "Liderazgo", "Atención al cliente",
    "Resolución de problemas", "Organización", "Microsoft Excel", "Inglés",
    "Python", "JavaScript", "React", "SQL", "Atención al detalle",
    "Cocina caliente", "Cocina fría", "Repostería", "Higiene alimentaria",
    "Automatización industrial", "Electrónica", "Mecánica",
    "Marketing digital", "Ventas", "Contabilidad", "Análisis de datos",
];

const IDIOMAS = [
    "Inglés - A2", "Inglés - B1", "Inglés - B2",
    "Español - Nativo", "Maya - A1", "Francés - A1",
];

const SECTORES = [
    "Tecnología", "Turismo", "Manufactura", "Alimentos y Bebidas", "Servicios Financieros",
    "Logística", "Salud", "Educación", "Construcción", "Comercio",
];

const CARGOS = [
    "Director de Recursos Humanos",
    "Gerente de Capital Humano",
    "Reclutador Senior",
    "Jefe de Selección",
    "Coordinador de Talento",
    "Director de Operación",
];

const NOMBRES = [
    "Sofía", "Mateo", "Valeria", "Emiliano", "Renata", "Santiago",
    "Camila", "Sebastián", "Isabella", "Diego", "Victoria", "Andrés",
    "Paula", "Daniel", "Luciana", "Gabriel", "Mariana", "Lucas",
    "Ana Lucía", "Iván", "Renata", "Joaquín", "Estefanía", "Bruno",
    "Constanza", "Maximiliano", "Fabiola", "Tomás", "Regina",
];

const APELLIDOS = [
    "Mendoza", "Pech", "Cauich", "Cab", "Poot", "May", "Chi",
    "Cocom", "Pérez", "García", "Martínez", "Hernández",
    "Castillo", "Domínguez", "Santamaría", "Vázquez",
    "Arroyo", "Pineda", "Solís", "Treviño", "Galván", "Ibarra",
    "Llamas", "Quirós", "Cervantes", "Rincón", "Esquivel",
];

const EMPRESAS_NOMBRES = [
    "Acuarela Studios", "Andamio Consultores", "Bahía Estratégica", "Bitácora Caribeña",
    "Caribe Logistics", "Coyote Software", "Cumbres Energía", "DeltaPyme",
    "EnlaceRH", "Estuario Tours", "Finca Maya", "Frescor del Caribe",
    "Garza Audiovisual", "Glifo Diseño", "Henequén Hospitality", "Hilo Rojo Consulting",
    "Jaguar Tech", "Jarocho Foods", "Kauil Soluciones", "Litoral Analytics",
    "Macaw Engineering", "Magenta Marketing", "Marabunta BPO", "Marlin Print",
    "Nopal Digital", "Nido Salud", "Obvio Studio", "Onda Maya",
    "Pargo Retail", "Pelícano Catering", "Quetzal Soft", "Quinta HR",
    "Rumbo Freight", "Sábila Médica", "Sabueso Industrial", "Sotavento Energia",
    "Tabla Consulting", "Tiburón Foods", "Tropicarga Logistica", "Tuut Print",
    "Umbral Cloud", "Urbe Diseño", "Velamen Studios", "Vorágine Tech",
    "Volcán Marketing", "Yax Devs", "Yeti Data", "Zafiro Hospitality",
    "Zenit Gastronómica",
];

const DISTRIBUCION_ESTUDIANTES = [
    { carreraId: 1, nombre: "TSU en Gastronomía", cantidad: 6 },
    { carreraId: 2, nombre: "TSU en Desarrollo de Negocios", cantidad: 6 },
    { carreraId: 3, nombre: "TSU en Mecatrónica", cantidad: 6 },
    { carreraId: 4, nombre: "TSU en Tecnologías de la Información", cantidad: 6 },
    { carreraId: 5, nombre: "Licenciatura en Gastronomía", cantidad: 7 },
    { carreraId: 6, nombre: "Innovación de Negocios y Mercadotecnia", cantidad: 7 },
    { carreraId: 7, nombre: "Ingeniería en Mecatrónica", cantidad: 6 },
    { carreraId: 8, nombre: "Desarrollo y Gestión de Software", cantidad: 6 },
];

interface EmpresaFixture {
    correo: string;
    nombre_comercial: string;
    razon_social: string;
    estado: string;
    municipio: string;
    contacto: { nombre: string; apellido: string; cargo: string };
    telefono: string;
}

interface EstudianteFixture {
    correo: string;
    nombre: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    matricula: string;
    carreraId: number;
    estatus: "ACTIVO" | "EGRESADO";
    periodo: number | null;
}

function buildEmpresas(): EmpresaFixture[] {
    const items: EmpresaFixture[] = [];
    for (let i = 1; i <= 50; i += 1) {
        const idx = i - 1;
        const nombre = EMPRESAS_NOMBRES[idx] ?? `Empresa Stress ${i}`;
        const contacto = NOMBRES[idx % NOMBRES.length];
        const apellido = APELLIDOS[(idx * 3) % APELLIDOS.length];
        const cargo = CARGOS[idx % CARGOS.length];
        const ubicacion = UBICACIONES[idx % UBICACIONES.length];
        const telefono = `983${String(1000000 + idx * 17).slice(0, 7)}`;
        items.push({
            correo: `${STRESS_PREFIX}.empresa.${String(i).padStart(3, "0")}@${STRESS_CORREO_DOMINIO}`,
            nombre_comercial: nombre,
            razon_social: `${nombre} S.A. de C.V.`,
            estado: ubicacion.estado,
            municipio: ubicacion.municipio,
            contacto: { nombre: contacto, apellido, cargo },
            telefono,
        });
    }
    return items;
}

function buildEstudiantes(): EstudianteFixture[] {
    const items: EstudianteFixture[] = [];
    let seq = 1;
    for (const grupo of DISTRIBUCION_ESTUDIANTES) {
        for (let i = 0; i < grupo.cantidad; i += 1) {
            const idx = seq - 1;
            const base = String(seq).padStart(3, "0");
            const estatus: "ACTIVO" | "EGRESADO" = grupo.cantidad > i + 5 ? "ACTIVO" : "EGRESADO";
            const periodo = estatus === "ACTIVO" ? (idx % 11) + 1 : null;
            items.push({
                correo: `${STRESS_PREFIX}.estudiante.${base}@${STRESS_CORREO_DOMINIO}`,
                nombre: NOMBRES[idx % NOMBRES.length],
                apellidoPaterno: APELLIDOS[idx % APELLIDOS.length],
                apellidoMaterno: APELLIDOS[(idx * 5) % APELLIDOS.length],
                matricula: `9${base}${String((seq * 37) % 1000).padStart(3, "0")}`,
                carreraId: grupo.carreraId,
                estatus,
                periodo,
            });
            seq += 1;
        }
    }
    return items;
}

function elegirHabilidades(cantidad: number, semilla: number): string[] {
    const resultado: string[] = [];
    let cursor = semilla;
    let intentos = 0;
    while (resultado.length < cantidad && intentos < 50) {
        const propuesta = HABILIDADES[cursor % HABILIDADES.length];
        if (!resultado.includes(propuesta)) resultado.push(propuesta);
        cursor += 1;
        intentos += 1;
    }
    return resultado;
}

function elegirIdiomas(cantidad: number, semilla: number): string[] {
    const resultado: string[] = [];
    let cursor = semilla;
    let intentos = 0;
    while (resultado.length < cantidad && intentos < 30) {
        const propuesta = IDIOMAS[cursor % IDIOMAS.length];
        if (!resultado.includes(propuesta)) resultado.push(propuesta);
        cursor += 1;
        intentos += 1;
    }
    return resultado;
}

const PDF_BASE64_TINY = "JVBERi0xLjEKJeLjz9YKMyAwIG9iago8PC9MZW5ndGggMTk+PnN0cmVhbQp4nDPQM1Qo5ypUMABFAQYHCmVuZHN0cmVhbQplbmRvYmoKeHJlZgo1IDAgUgo=";

interface LimpiezaResultado {
    empresasEliminadas: number;
    estudiantesEliminados: number;
    vacantesEliminadas: number;
    adminTocados: boolean;
}

async function limpiarFixtures(): Promise<LimpiezaResultado> {
    const resultado: LimpiezaResultado = {
        empresasEliminadas: 0,
        estudiantesEliminados: 0,
        vacantesEliminadas: 0,
        adminTocados: false,
    };

    const stressUsuarios = await prisma.user.findMany({
        where: {
            OR: [
                { correo: { startsWith: `${STRESS_PREFIX}.` } },
                { correo: { endsWith: `@${STRESS_CORREO_DOMINIO}` } },
                { correo: { in: KNOWN_DEMO_EMAILS } },
            ],
        },
        select: { id: true, correo: true, rol: true },
    });

    const adminTocados = stressUsuarios.some((u) => u.rol === "ADMIN");
    if (adminTocados) {
        resultado.adminTocados = true;
        throw new Error(
            "La limpieza intentaria borrar administradores. Cancela la ejecucion para evitar afectar cuentas ADMIN.",
        );
    }

    const empresaIds = (await prisma.empresa.findMany({
        where: {
            usuarioId: { in: stressUsuarios.map((u) => u.id) },
        },
        select: { id: true },
    })).map((e) => e.id);

    if (empresaIds.length > 0) {
        const vacEliminadas = await prisma.vacante.deleteMany({ where: { empresaId: { in: empresaIds } } });
        resultado.vacantesEliminadas = vacEliminadas.count;
        const empresasEliminadas = await prisma.empresa.deleteMany({ where: { id: { in: empresaIds } } });
        resultado.empresasEliminadas = empresasEliminadas.count;
    }

    const estudianteIds = (await prisma.estudiante.findMany({
        where: { usuarioId: { in: stressUsuarios.map((u) => u.id) } },
        select: { id: true },
    })).map((e) => e.id);

    if (estudianteIds.length > 0) {
        await prisma.postulacion.deleteMany({ where: { estudianteId: { in: estudianteIds } } });
        const usuariosEliminados = await prisma.user.deleteMany({
            where: { id: { in: stressUsuarios.map((u) => u.id) } },
        });
        resultado.estudiantesEliminados += usuariosEliminados.count;
    }

    return resultado;
}

async function asegurarUniversidad(): Promise<void> {
    const existente = await prisma.universidad.findFirst({ where: { siglas: "UTCH" } });
    if (!existente) {
        await prisma.universidad.create({
            data: {
                nombre: "Universidad Tecnologica de Chetumal",
                siglas: "UTCH",
                tipo_periodo: "CUATRIMESTRE",
            },
        });
    }
}

async function asegurarCarreras(): Promise<void> {
    const deseadas: Array<{ id: number; nombre: string }> = [
        { id: 1, nombre: "TSU en Gastronomía" },
        { id: 2, nombre: "TSU en Desarrollo de Negocios (área Mercadotecnia)" },
        { id: 3, nombre: "TSU en Mecatrónica (área Sistemas de Manufactura Flexible)" },
        { id: 4, nombre: "TSU en Tecnologías de la Información (área Desarrollo de Software Multiplataforma)" },
        { id: 5, nombre: "Licenciatura en Gastronomía" },
        { id: 6, nombre: "Licenciatura en Innovación de Negocios y Mercadotecnia" },
        { id: 7, nombre: "Ingeniería en Mecatrónica" },
        { id: 8, nombre: "Ingeniería en Desarrollo y Gestión de Software" },
    ];
    for (const d of deseadas) {
        const existente = await prisma.carrera.findUnique({ where: { id: d.id } });
        if (existente) {
            if (existente.nombre !== d.nombre) {
                await prisma.carrera.update({ where: { id: d.id }, data: { nombre: d.nombre } });
            }
        } else {
            await prisma.carrera.create({ data: { nombre: d.nombre } });
        }
    }
}

function datosEstudianteCreate(e: EstudianteFixture) {
    return {
        nombre: e.nombre,
        apellidoPaterno: e.apellidoPaterno,
        apellidoMaterno: e.apellidoMaterno,
        matricula: e.matricula,
        estatus_academico: e.estatus,
        periodo_academico: e.periodo,
        universidadId: 1,
        carreraId: e.carreraId,
        reubicacion: "NO_DISPONIBLE" as const,
        habilidades: elegirHabilidades(4, Math.max(1, e.matricula.length * 7)),
        idiomas: elegirIdiomas(2, Math.max(2, e.matricula.length * 5)),
        enlaces: {},
        bio: "Estudiante stress para pruebas de carga.",
        municipio: "Othon P. Blanco",
        estado: "Quintana Roo",
        perfil_completado_at: new Date(),
        compartir_experiencia: true,
        compartir_proyectos: true,
        compartir_habilidades: true,
        compartir_idiomas: true,
        compartir_educacion: true,
    };
}

function datosEstudianteUpdate(e: EstudianteFixture) {
    return {
        nombre: e.nombre,
        apellidoPaterno: e.apellidoPaterno,
        apellidoMaterno: e.apellidoMaterno,
        matricula: e.matricula,
        estatus_academico: e.estatus,
        periodo_academico: e.periodo,
        universidadId: 1,
        carreraId: e.carreraId,
        habilidades: elegirHabilidades(4, Math.max(1, e.matricula.length * 7)),
        idiomas: elegirIdiomas(2, Math.max(2, e.matricula.length * 5)),
        bio: "Estudiante stress para pruebas de carga.",
        municipio: "Othon P. Blanco",
        estado: "Quintana Roo",
        perfil_completado_at: new Date(),
    };
}

/** RN-POS-05 (DEC-042, KAN-42): el CV del perfil es un archivo de `ArchivoCV`, uno por estudiante y contenido. */
async function asegurarCVStress(correo: string) {
    const contenido = Buffer.from(PDF_BASE64_TINY, "base64");
    const hash = createHash("sha256").update(contenido).digest("hex");
    const estudiante = await prisma.estudiante.findFirstOrThrow({ where: { usuario: { correo } }, select: { id: true } });
    const archivo = await prisma.archivoCV.upsert({
        where: { estudianteId_hash: { estudianteId: estudiante.id, hash } },
        update: {},
        create: { estudianteId: estudiante.id, hash, contenido: new Uint8Array(contenido), tamano: contenido.length },
        select: { id: true },
    });
    await prisma.estudiante.update({ where: { id: estudiante.id }, data: { cvArchivoId: archivo.id } });
}

async function cargarEstudiantes(): Promise<{ creados: number; actualizados: number }> {
    const passwordHash = await bcrypt.hash(SHARED_PASSWORD, 10);
    const lista = buildEstudiantes();
    let creados = 0;
    let actualizados = 0;
    for (const e of lista) {
        const existente = await prisma.user.findUnique({ where: { correo: e.correo } });
        if (existente) {
            await prisma.user.update({
                where: { correo: e.correo },
                data: {
                    password_hash: passwordHash,
                    rol: "ESTUDIANTE",
                    verifiedAt: new Date(),
                    estadoCuenta: "ACTIVA",
                    aceptaTerminos: true,
                    terminosAceptadosAt: new Date(),
                    aceptaNotificacionesEmpleo: true,
                    estudiante: { update: datosEstudianteUpdate(e) },
                },
            });
            actualizados += 1;
        } else {
            await prisma.user.create({
                data: {
                    correo: e.correo,
                    password_hash: passwordHash,
                    rol: "ESTUDIANTE",
                    verifiedAt: new Date(),
                    estadoCuenta: "ACTIVA",
                    aceptaTerminos: true,
                    terminosAceptadosAt: new Date(),
                    aceptaNotificacionesEmpleo: true,
                    estudiante: { create: datosEstudianteCreate(e) },
                },
            });
            creados += 1;
        }
        await asegurarCVStress(e.correo);
    }
    return { creados, actualizados };
}

function datosEmpresaCreate(e: EmpresaFixture, idx: number) {
    return {
        nombre_comercial: e.nombre_comercial,
        descripcion: `Empresa de pruebas #${idx + 1} del banco de datos stress (${SECTORES[idx % SECTORES.length]}).`,
        razon_social: e.razon_social,
        sitio_web: "",
        enlaces: {},
        estado: e.estado,
        municipio: e.municipio,
        nombre: e.contacto.nombre,
        apellidoPaterno: e.contacto.apellido,
        apellidoMaterno: "",
        cargo_contacto: e.contacto.cargo,
        telefono_contacto: e.telefono,
        estatus_verificacion: "APROBADA" as const,
        contactoAutorizado: true,
        contactoAutorizadoAt: new Date(),
        motivo_rechazo: null,
        fotos_empresa: [],
    };
}

function datosEmpresaUpdate(e: EmpresaFixture, idx: number) {
    return {
        nombre_comercial: e.nombre_comercial,
        descripcion: `Empresa de pruebas #${idx + 1} del banco de datos stress (${SECTORES[idx % SECTORES.length]}).`,
        razon_social: e.razon_social,
        estado: e.estado,
        municipio: e.municipio,
        nombre: e.contacto.nombre,
        apellidoPaterno: e.contacto.apellido,
        cargo_contacto: e.contacto.cargo,
        telefono_contacto: e.telefono,
        estatus_verificacion: "APROBADA" as const,
        contactoAutorizado: true,
        contactoAutorizadoAt: new Date(),
    };
}

async function cargarEmpresas(): Promise<{ creadas: number; actualizadas: number; empresaIds: number[] }> {
    const passwordHash = await bcrypt.hash(SHARED_PASSWORD, 10);
    const lista = buildEmpresas();
    let creadas = 0;
    let actualizadas = 0;
    const empresaIds: number[] = [];
    for (let i = 0; i < lista.length; i += 1) {
        const e = lista[i];
        const existente = await prisma.user.findUnique({ where: { correo: e.correo } });
        if (existente) {
            await prisma.user.update({
                where: { correo: e.correo },
                data: {
                    password_hash: passwordHash,
                    rol: "EMPRESA",
                    verifiedAt: new Date(),
                    estadoCuenta: "ACTIVA",
                    aceptaTerminos: true,
                    terminosAceptadosAt: new Date(),
                    aceptaNotificacionesEmpleo: true,
                    empresa: { update: datosEmpresaUpdate(e, i) },
                },
            });
            actualizadas += 1;
        } else {
            await prisma.user.create({
                data: {
                    correo: e.correo,
                    password_hash: passwordHash,
                    rol: "EMPRESA",
                    verifiedAt: new Date(),
                    estadoCuenta: "ACTIVA",
                    aceptaTerminos: true,
                    terminosAceptadosAt: new Date(),
                    aceptaNotificacionesEmpleo: true,
                    empresa: { create: datosEmpresaCreate(e, i) },
                },
            });
            creadas += 1;
        }
        const userConsultado = await prisma.user.findUnique({
            where: { correo: e.correo },
            select: { empresa: { select: { id: true } } },
        });
        const id = userConsultado?.empresa?.id;
        if (id) empresaIds.push(id);
    }
    return { creadas, actualizadas, empresaIds };
}

async function cargarVacantes(empresaIds: number[]): Promise<number> {
    let creadas = 0;
    const hoy = new Date();
    for (let i = 0; i < empresaIds.length; i += 1) {
        const empresaId = empresaIds[i];
        for (let j = 0; j < TITULOS_VACANTE.length; j += 1) {
            const plantilla = TITULOS_VACANTE[j];
            const titulo = `${plantilla.titulo} #${i * 10 + j + 1}`;
            const existe = await prisma.vacante.findFirst({
                where: { empresaId, titulo },
            });
            if (existe) continue;

            const ubicacion = UBICACIONES[(i + j) % UBICACIONES.length];
            const fechaLimite = new Date(hoy);
            fechaLimite.setDate(fechaLimite.getDate() + 30 + ((j * 7) % 60));
            fechaLimite.setHours(23, 59, 59, 0);

            const sueldoMin = plantilla.contrato === "ESTADIA" ? 4000 + (j % 3) * 1000 : 9000 + (j % 4) * 1500;
            const sueldoMax = sueldoMin + 4000 + ((j * 3) % 5) * 1000;

            await prisma.vacante.create({
                data: {
                    empresaId,
                    titulo,
                    descripcion: plantilla.descripcion,
                    tipo_contrato: plantilla.contrato,
                    modalidad: plantilla.modalidad,
                    estado: ubicacion.estado,
                    municipio: ubicacion.municipio,
                    horario: plantilla.contrato === "ESTADIA" ? "L-V 8:00 - 14:00" : "L-V 9:00 - 18:00",
                    habilidades_req: elegirHabilidades(3, i + j + 3),
                    idiomas_req: elegirIdiomas(1, i + j + 5),
                    sueldo_min: sueldoMin,
                    sueldo_max: sueldoMax,
                    numPosiciones: 1 + (j % 3),
                    fecha_limite: fechaLimite,
                    estatus: "ABIERTA",
                },
            });
            creadas += 1;
        }
    }
    return creadas;
}

async function confirmarDestinoDesarrollo(): Promise<void> {
    const databaseUrl = process.env.DATABASE_URL ?? "";
    if (!databaseUrl) throw new Error("DATABASE_URL vacia.");
    const permitidas = ["localhost", "127.0.0.1", "::1", "jobby_db"];
    if (!permitidas.some((prefijo) => databaseUrl.includes(prefijo))) {
        throw new Error(
            `DATABASE_URL no parece local (${databaseUrl.replace(/:[^:@/]+@/, ":***@")}). Cancela la carga.`,
        );
    }
    if (process.env.NODE_ENV === "production") {
        throw new Error("La seed de estres no se ejecuta si NODE_ENV=production.");
    }
}

async function preflightConteo(origen: string): Promise<{ empresas: number; estudiantes: number; vacantes: number }> {
    const stressUsuarios = await prisma.user.findMany({
        where: {
            OR: [
                { correo: { startsWith: `${STRESS_PREFIX}.` } },
                { correo: { endsWith: `@${STRESS_CORREO_DOMINIO}` } },
                { correo: { in: KNOWN_DEMO_EMAILS } },
            ],
        },
        select: { id: true },
    });
    const ids = stressUsuarios.map((u) => u.id);
    const [empresas, estudiantes, vacantes] = await Promise.all([
        prisma.empresa.count({ where: { usuarioId: { in: ids } } }),
        prisma.estudiante.count({ where: { usuarioId: { in: ids } } }),
        prisma.vacante.count({ where: { empresa: { usuarioId: { in: ids } } } }),
    ]);
    const tag = origen === "pre-carga" ? "antes" : "despues";
    console.log(`Conteo ${tag}: ${empresas} empresas, ${estudiantes} estudiantes, ${vacantes} vacantes.`);
    return { empresas, estudiantes, vacantes };
}

async function main() {
    if (!process.argv.includes("--confirmar")) {
        console.error("Para ejecutar la seed de estres debes a\u00f1adir --confirmar. Abortando.");
        process.exitCode = 1;
        return;
    }
    await confirmarDestinoDesarrollo();

    console.log("Limpiando fixtures stress y emails de demo conocidos...");
    const limpieza = await limpiarFixtures();
    console.log(`Limpieza completada: ${limpieza.empresasEliminadas} empresas, ${limpieza.estudiantesEliminados} estudiantes, ${limpieza.vacantesEliminadas} vacantes.`);

    await preflightConteo("pre-carga");

    await asegurarUniversidad();
    await asegurarCarreras();

    console.log("Cargando 50 estudiantes...");
    const est = await cargarEstudiantes();
    console.log(`Estudiantes stress: ${est.creados} creados, ${est.actualizados} actualizados este ciclo.`);

    console.log("Cargando 50 empresas...");
    const emp = await cargarEmpresas();
    console.log(`Empresas stress: ${emp.creadas} creadas, ${emp.actualizadas} actualizadas este ciclo; ${emp.empresaIds.length} listas para publicar vacantes.`);

    console.log("Cargando 10 vacantes por empresa...");
    const vacantesCreadas = await cargarVacantes(emp.empresaIds);
    console.log(`Vacantes stress: ${vacantesCreadas} creadas este ciclo.`);

    const final = await preflightConteo("post-carga");

    if (final.estudiantes < 50 || final.empresas < 50 || final.vacantes < 500) {
        console.warn(
            `Conteos inferiores a los esperados: est=${final.estudiantes}/50 emp=${final.empresas}/50 vac=${final.vacantes}/500.`,
        );
    } else {
        console.log(`Conteos esperados alcanzados: est=${final.estudiantes} emp=${final.empresas} vac=${final.vacantes}.`);
    }
    console.log(`Contrasena compartida para todos los usuarios stress: ${SHARED_PASSWORD}`);
}

main()
    .catch((e) => {
        console.error("Error seed-stress:", e);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
