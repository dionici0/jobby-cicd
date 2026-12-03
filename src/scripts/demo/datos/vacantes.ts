/*
 * Las vacantes de la siembra. Solo las publica una empresa que fue aprobada (las de la suspendida y la desactivada se
 * publicaron antes). Las fechas son relativas al día de la siembra y respetan RN-VAC-04: la fecha límite queda entre
 * el día siguiente a la publicación y 90 días después.
 *
 * Para no mandar correos de la tarea diaria a cuentas inventadas: las vencidas no tienen candidatos pendientes (a los
 * 30 días la tarea les respondería) y las abiertas cierran dentro de 3 a 9 semanas.
 */

import type { ModalidadTrabajo, TipoContrato } from "@prisma/client";

export type EstadoDemoVacante =
    | "ABIERTA"
    | "PAUSADA"
    | "VENCIDA"
    /** «Cerrar vacante» de la empresa (CANCELADA_EMPRESA): los pendientes reciben «No seleccionada». */
    | "CERRADA_EMPRESA"
    /** Cerrada al desactivar la cuenta de la empresa (EMPRESA_DESACTIVADA). */
    | "CERRADA_DESACTIVADA";

export type VacanteDemo = {
    clave: string;
    empresa: string;
    titulo: string;
    descripcion: string;
    tipo_contrato: TipoContrato;
    modalidad: ModalidadTrabajo;
    /** Si no se indica, el de la empresa. */
    municipio?: string;
    /** «HH:mm - HH:mm», como lo pide el formulario de la vacante. */
    horario: string;
    habilidades_req: string[];
    idiomas_req: string[];
    sueldo_min: number | null;
    sueldo_max: number | null;
    estadoDemo: EstadoDemoVacante;
    publicadaHaceDias: number;
    /** Días desde hoy hasta la fecha límite (negativo: ya pasó). */
    cierraEnDias: number;
};

export const VACANTES_DEMO: VacanteDemo[] = [
    // Nodo Caribe Software (empresa 1 de la demostración)
    {
        clave: "nodo-fullstack",
        empresa: "nodo-caribe",
        titulo: "Desarrollador(a) Full Stack Junior",
        descripcion:
            "Te sumarás a un equipo que desarrolla sistemas de reservaciones y punto de venta para hoteles de la región.\n\nResponsabilidades:\n- Desarrollar pantallas en React y Next.js.\n- Construir servicios REST con Node.js y PostgreSQL.\n- Participar en revisiones de código y en las ceremonias del equipo.\n\nOfrecemos prestaciones de ley, horario flexible y un mentor asignado durante tus primeros seis meses.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "HIBRIDO",
        horario: "09:00 - 17:00",
        habilidades_req: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Git"],
        idiomas_req: ["Inglés - B1"],
        sueldo_min: 14000,
        sueldo_max: 18000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 16,
        cierraEnDias: 30,
    },
    {
        clave: "nodo-estadia-movil",
        empresa: "nodo-caribe",
        titulo: "Estadía en desarrollo de aplicaciones móviles",
        descripcion:
            "Buscamos estudiantes de Desarrollo y Gestión de Software para su estadía. Trabajarás en la app de un cliente del sector turístico, con acompañamiento de un desarrollador senior.\n\nAprenderás a publicar en tiendas de aplicaciones, a escribir pruebas y a trabajar con historias de usuario. Hay apoyo económico mensual.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 15:00",
        habilidades_req: ["JavaScript", "React", "REST API", "Git"],
        idiomas_req: [],
        sueldo_min: 4000,
        sueldo_max: 5000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 12,
        cierraEnDias: 40,
    },
    {
        clave: "nodo-soporte",
        empresa: "nodo-caribe",
        titulo: "Soporte técnico a clientes (medio tiempo)",
        descripcion:
            "Atenderás por teléfono y chat a los usuarios de nuestros sistemas, documentarás incidencias y darás seguimiento con el equipo de desarrollo. Ideal para quien estudia y quiere experiencia en atención a clientes de software.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "REMOTO",
        horario: "15:00 - 19:00",
        habilidades_req: ["Soporte técnico", "Atención al cliente", "Comunicación efectiva"],
        idiomas_req: [],
        sueldo_min: 6000,
        sueldo_max: 7000,
        estadoDemo: "PAUSADA",
        publicadaHaceDias: 20,
        cierraEnDias: 25,
    },
    {
        clave: "nodo-qa",
        empresa: "nodo-caribe",
        titulo: "Practicante de pruebas de software (QA)",
        descripcion:
            "Diseñarás y ejecutarás casos de prueba para nuestras aplicaciones web, reportarás errores y ayudarás a automatizar pruebas con Cypress.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "HIBRIDO",
        horario: "09:00 - 13:00",
        habilidades_req: ["Testing", "Cypress", "JavaScript"],
        idiomas_req: [],
        sueldo_min: 5000,
        sueldo_max: 6000,
        estadoDemo: "CERRADA_EMPRESA",
        publicadaHaceDias: 45,
        cierraEnDias: -10,
    },

    // Cocina Raíz Maya
    {
        clave: "raiz-cocinero",
        empresa: "raiz-maya",
        titulo: "Cocinero(a) de línea",
        descripcion:
            "Prepararás los platillos de la carta en la línea caliente: cochinita, relleno negro, panuchos y pescado. Buscamos orden, limpieza y gusto por la cocina regional. Damos alimentos en turno y capacitación con nuestro chef.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "12:00 - 20:00",
        habilidades_req: ["Cocina regional", "Mise en place", "Higiene alimentaria", "Trabajo en equipo"],
        idiomas_req: [],
        sueldo_min: 9000,
        sueldo_max: 11000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 10,
        cierraEnDias: 35,
    },
    {
        clave: "raiz-estadia",
        empresa: "raiz-maya",
        titulo: "Estadía en cocina regional",
        descripcion:
            "Estadía para estudiantes de Gastronomía. Rotarás por cocina fría, caliente y pastelería, y participarás en el desarrollo de un platillo nuevo para la carta de temporada.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "10:00 - 17:00",
        habilidades_req: ["Cocina regional", "Desarrollo de recetas", "Costeo de recetas"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 8,
        cierraEnDias: 45,
    },
    {
        clave: "raiz-mesero",
        empresa: "raiz-maya",
        titulo: "Mesero(a) de fin de semana",
        descripcion: "Atención a mesas los fines de semana, toma de órdenes y cobro. Se comparten propinas.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "13:00 - 22:00",
        habilidades_req: ["Atención al cliente", "Trabajo en equipo"],
        idiomas_req: [],
        sueldo_min: 3000,
        sueldo_max: 3500,
        estadoDemo: "VENCIDA",
        publicadaHaceDias: 50,
        cierraEnDias: -6,
    },

    // Hotel Arrecife Azul
    {
        clave: "arrecife-recepcion",
        empresa: "arrecife-azul",
        titulo: "Recepcionista bilingüe",
        descripcion:
            "Recibirás a los huéspedes, gestionarás reservaciones en nuestro sistema y resolverás sus solicitudes durante la estancia. Buscamos trato amable, orden y buen nivel de inglés.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "07:00 - 15:00",
        habilidades_req: ["Atención al cliente", "Comunicación efectiva", "Excel"],
        idiomas_req: ["Inglés - B2"],
        sueldo_min: 10000,
        sueldo_max: 12000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 14,
        cierraEnDias: 28,
    },
    {
        clave: "arrecife-estadia-ayb",
        empresa: "arrecife-azul",
        titulo: "Estadía en alimentos y bebidas",
        descripcion:
            "Estadía en el restaurante y bar del hotel: montaje de desayunos buffet, servicio a la carta y coctelería básica. Incluye alimentos y transporte desde Bacalar centro.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "07:00 - 14:00",
        habilidades_req: ["Buffet", "Atención al cliente", "Coctelería básica"],
        idiomas_req: ["Inglés - A2"],
        sueldo_min: 3500,
        sueldo_max: 4500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 9,
        cierraEnDias: 50,
    },
    {
        clave: "arrecife-ayudante",
        empresa: "arrecife-azul",
        titulo: "Ayudante de cocina (temporada)",
        descripcion: "Apoyo en cocina durante la temporada alta: limpieza, preparación de ingredientes y montaje.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "07:00 - 15:00",
        habilidades_req: ["Mise en place", "Higiene alimentaria"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4000,
        estadoDemo: "CERRADA_EMPRESA",
        publicadaHaceDias: 35,
        cierraEnDias: 5,
    },

    // Automatización Peninsular
    {
        clave: "autopen-plc",
        empresa: "autopen",
        titulo: "Técnico(a) en automatización con PLC",
        descripcion:
            "Programarás y pondrás en marcha tableros de control con PLC y HMI, y atenderás servicios de mantenimiento en plantas de clientes. Habrá viajes cortos dentro del estado, con viáticos pagados.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 17:00",
        habilidades_req: ["PLC", "HMI", "Automatización industrial", "Control automático", "AutoCAD"],
        idiomas_req: ["Inglés - A2"],
        sueldo_min: 13000,
        sueldo_max: 16000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 18,
        cierraEnDias: 30,
    },
    {
        clave: "autopen-estadia",
        empresa: "autopen",
        titulo: "Estadía en mantenimiento industrial",
        descripcion:
            "Estadía para estudiantes de Mecatrónica. Participarás en el plan de mantenimiento preventivo de un ingenio azucarero de la región, con diagnóstico de fallas y documentación técnica.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        municipio: "Othón P. Blanco",
        horario: "07:00 - 15:00",
        habilidades_req: ["Mantenimiento preventivo", "Diagnóstico de fallas", "Neumática", "Hidráulica"],
        idiomas_req: [],
        sueldo_min: 4000,
        sueldo_max: 5000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 11,
        cierraEnDias: 42,
    },
    {
        clave: "autopen-cad",
        empresa: "autopen",
        titulo: "Dibujante CAD (medio tiempo)",
        descripcion: "Elaborarás planos eléctricos y de tableros en AutoCAD a partir de levantamientos en campo.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "HIBRIDO",
        horario: "09:00 - 13:00",
        habilidades_req: ["AutoCAD", "SolidWorks"],
        idiomas_req: [],
        sueldo_min: 5500,
        sueldo_max: 6500,
        estadoDemo: "PAUSADA",
        publicadaHaceDias: 24,
        cierraEnDias: 20,
    },

    // Mercadito Digital
    {
        clave: "mercadito-cm",
        empresa: "mercadito-digital",
        titulo: "Community manager",
        descripcion:
            "Llevarás las redes sociales de 4 a 5 clientes: calendario de contenidos, publicaciones, respuesta a mensajes y reportes mensuales. Trabajarás con diseño y fotografía.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "HIBRIDO",
        horario: "09:00 - 18:00",
        habilidades_req: ["Redes sociales", "Marketing digital", "Publicidad digital", "Branding"],
        idiomas_req: ["Inglés - B1"],
        sueldo_min: 11000,
        sueldo_max: 13000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 7,
        cierraEnDias: 38,
    },
    {
        clave: "mercadito-estadia",
        empresa: "mercadito-digital",
        titulo: "Estadía en mercadotecnia digital",
        descripcion:
            "Estadía para estudiantes de Negocios y Mercadotecnia. Apoyarás en campañas pagadas, análisis de resultados y propuestas para clientes. Puede hacerse a distancia desde Chetumal.",
        tipo_contrato: "ESTADIA",
        modalidad: "REMOTO",
        horario: "09:00 - 15:00",
        habilidades_req: ["Marketing digital", "SEM", "Análisis de mercado", "Excel"],
        idiomas_req: [],
        sueldo_min: 4000,
        sueldo_max: 4500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 13,
        cierraEnDias: 33,
    },
    {
        clave: "mercadito-diseno",
        empresa: "mercadito-digital",
        titulo: "Diseñador(a) gráfico(a) (medio tiempo)",
        descripcion: "Diseño de piezas para redes sociales, presentaciones y material impreso para nuestros clientes.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "REMOTO",
        horario: "10:00 - 14:00",
        habilidades_req: ["Branding", "Redes sociales"],
        idiomas_req: [],
        sueldo_min: 6000,
        sueldo_max: 7500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 5,
        cierraEnDias: 45,
    },

    // Café Grano del Sur (empresa 2 de la demostración: publica una vacante en vivo)
    {
        clave: "grano-barista",
        empresa: "grano-sur",
        titulo: "Barista (medio tiempo)",
        descripcion:
            "Prepararás bebidas de espresso y métodos de filtrado, atenderás la barra y cuidarás la limpieza del área. Te capacitamos en catación y latte art.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "16:00 - 21:00",
        habilidades_req: ["Barismo", "Latte art", "Atención al cliente"],
        idiomas_req: [],
        sueldo_min: 5000,
        sueldo_max: 6000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 6,
        cierraEnDias: 40,
    },

    // Distribuidora Frontera Sur
    {
        clave: "frontera-admin",
        empresa: "frontera-sur",
        titulo: "Auxiliar administrativo de ventas",
        descripcion:
            "Capturarás pedidos, darás seguimiento a la cobranza y prepararás reportes de ventas por ruta. Buscamos manejo de Excel y orden.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 17:00",
        habilidades_req: ["Excel avanzado", "Ventas", "CRM", "KPIs"],
        idiomas_req: [],
        sueldo_min: 9500,
        sueldo_max: 11000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 15,
        cierraEnDias: 25,
    },
    {
        clave: "frontera-estadia",
        empresa: "frontera-sur",
        titulo: "Estadía en logística y cadena de suministro",
        descripcion:
            "Analizarás las rutas de reparto y el inventario del almacén para proponer mejoras. Trabajarás con el gerente de operaciones.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 14:00",
        habilidades_req: ["Logística", "Cadena de suministro", "Excel", "Power BI"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 9,
        cierraEnDias: 47,
    },

    // Solaris Peninsular
    {
        clave: "solaris-instalador",
        empresa: "solaris",
        titulo: "Técnico(a) instalador(a) de sistemas fotovoltaicos",
        descripcion:
            "Instalarás paneles, inversores y protecciones en casas y comercios, siguiendo la norma y las medidas de seguridad. Te capacitamos y certificamos.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 16:00",
        habilidades_req: ["Electrónica analógica", "Instrumentación", "Mantenimiento preventivo"],
        idiomas_req: [],
        sueldo_min: 11000,
        sueldo_max: 13500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 17,
        cierraEnDias: 26,
    },
    {
        clave: "solaris-estadia",
        empresa: "solaris",
        titulo: "Estadía en ingeniería de proyectos solares",
        descripcion: "Apoyo en dimensionamiento de sistemas, levantamientos y monitoreo de producción.",
        tipo_contrato: "ESTADIA",
        modalidad: "HIBRIDO",
        horario: "09:00 - 15:00",
        habilidades_req: ["AutoCAD", "Adquisición de datos", "Excel"],
        idiomas_req: [],
        sueldo_min: 4000,
        sueldo_max: 4500,
        estadoDemo: "VENCIDA",
        publicadaHaceDias: 60,
        cierraEnDias: -4,
    },

    // Selva Telecom
    {
        clave: "selva-redes",
        empresa: "selva-telecom",
        titulo: "Técnico(a) de soporte de redes",
        descripcion:
            "Instalarás y darás mantenimiento a enlaces inalámbricos, routers y redes locales en comunidades de la zona maya. Se requiere disponibilidad para viajar.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 17:00",
        habilidades_req: ["Redes", "Soporte técnico", "Linux"],
        idiomas_req: [],
        sueldo_min: 10000,
        sueldo_max: 12500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 19,
        cierraEnDias: 24,
    },
    {
        clave: "selva-estadia-web",
        empresa: "selva-telecom",
        titulo: "Estadía en desarrollo web",
        descripcion:
            "Desarrollarás el portal de clientes: consulta de saldo, reportes de falla y pagos. Puedes hacer la estadía a distancia con reuniones semanales.",
        tipo_contrato: "ESTADIA",
        modalidad: "REMOTO",
        horario: "09:00 - 15:00",
        habilidades_req: ["PHP", "Laravel", "MySQL", "HTML", "CSS"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 10,
        cierraEnDias: 40,
    },

    // Pastelería Dulce Ceiba
    {
        clave: "ceiba-ayudante",
        empresa: "dulce-ceiba",
        titulo: "Ayudante de repostería",
        descripcion: "Apoyo en la producción diaria: masas, rellenos, horneado y decoración básica de pasteles.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "06:00 - 11:00",
        habilidades_req: ["Repostería", "Horneado", "Decoración de pasteles"],
        idiomas_req: [],
        sueldo_min: 4500,
        sueldo_max: 5500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 12,
        cierraEnDias: 30,
    },
    {
        clave: "ceiba-estadia",
        empresa: "dulce-ceiba",
        titulo: "Estadía en panadería y repostería",
        descripcion:
            "Estadía en nuestro obrador: producción de pan de temporada, control de mermas y desarrollo de un postre nuevo para la vitrina.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "07:00 - 14:00",
        habilidades_req: ["Panadería", "Pastelería", "Costeo de recetas"],
        idiomas_req: [],
        sueldo_min: 3000,
        sueldo_max: 3500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 8,
        cierraEnDias: 44,
    },

    // Ruta Maya Viva
    {
        clave: "ruta-ventas",
        empresa: "ruta-maya",
        titulo: "Asesor(a) de ventas turísticas",
        descripcion:
            "Atenderás a visitantes en mostrador y en línea, armarás paquetes de recorridos y darás seguimiento a reservaciones. Hay comisiones por venta.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "09:00 - 17:00",
        habilidades_req: ["Ventas", "Atención al cliente", "Negociación"],
        idiomas_req: ["Inglés - B1"],
        sueldo_min: 9000,
        sueldo_max: 12000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 14,
        cierraEnDias: 32,
    },
    {
        clave: "ruta-estadia",
        empresa: "ruta-maya",
        titulo: "Estadía en mercadotecnia turística",
        descripcion: "Diseñarás campañas para temporada baja y ayudarás a medir de dónde llegan nuestros clientes.",
        tipo_contrato: "ESTADIA",
        modalidad: "HIBRIDO",
        horario: "09:00 - 15:00",
        habilidades_req: ["Marketing digital", "Segmentación de clientes", "Redes sociales"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 6,
        cierraEnDias: 48,
    },

    // Cervecería Manatí
    {
        clave: "manati-produccion",
        empresa: "cerveceria-manati",
        titulo: "Auxiliar de producción cervecera",
        descripcion:
            "Apoyarás en la elaboración, fermentación y envasado. Llevarás los registros de lote y la limpieza de equipos.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "07:00 - 16:00",
        habilidades_req: ["Fermentación", "Higiene alimentaria", "Control de inventario"],
        idiomas_req: [],
        sueldo_min: 9000,
        sueldo_max: 10500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 11,
        cierraEnDias: 36,
    },
    {
        clave: "manati-estadia",
        empresa: "cerveceria-manati",
        titulo: "Estadía en control de calidad",
        descripcion: "Análisis sensorial y de laboratorio de cada lote, y propuesta de un plan de calidad.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 14:00",
        habilidades_req: ["Degustación", "Seguridad alimentaria"],
        idiomas_req: [],
        sueldo_min: 3500,
        sueldo_max: 4000,
        estadoDemo: "PAUSADA",
        publicadaHaceDias: 22,
        cierraEnDias: 22,
    },

    // Hotel Boutique Ola Cozumel
    {
        clave: "ola-chef",
        empresa: "ola-cozumel",
        titulo: "Chef de partida",
        descripcion:
            "Te harás cargo de la partida de pescados y mariscos del restaurante: producción, emplatado y control de inventario de tu estación.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "14:00 - 22:00",
        habilidades_req: ["Cocina internacional", "Emplatado", "Control de inventario", "Liderazgo en cocina"],
        idiomas_req: ["Inglés - B1"],
        sueldo_min: 13000,
        sueldo_max: 15000,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 13,
        cierraEnDias: 34,
    },
    {
        clave: "ola-estadia",
        empresa: "ola-cozumel",
        titulo: "Estadía en gestión hotelera",
        descripcion:
            "Rotarás por recepción, reservaciones y ventas del hotel. Ofrecemos hospedaje y alimentos durante la estadía.",
        tipo_contrato: "ESTADIA",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 16:00",
        habilidades_req: ["Atención al cliente", "Excel", "Ventas"],
        idiomas_req: ["Inglés - B2"],
        sueldo_min: 3000,
        sueldo_max: 3500,
        estadoDemo: "ABIERTA",
        publicadaHaceDias: 9,
        cierraEnDias: 46,
    },

    // Taller MecaSur (suspendida: sus vacantes quedaron pausadas al suspenderla)
    {
        clave: "mecasur-tecnico",
        empresa: "mecasur",
        titulo: "Técnico(a) en diagnóstico diésel",
        descripcion: "Diagnóstico electrónico y reparación de motores diésel de maquinaria agrícola.",
        tipo_contrato: "TIEMPO_COMPLETO",
        modalidad: "PRESENCIAL",
        horario: "08:00 - 17:00",
        habilidades_req: ["Diagnóstico de fallas", "Hidráulica", "Mantenimiento preventivo"],
        idiomas_req: [],
        sueldo_min: 10000,
        sueldo_max: 12000,
        estadoDemo: "PAUSADA",
        publicadaHaceDias: 25,
        cierraEnDias: 20,
    },
    {
        clave: "mecasur-ayudante",
        empresa: "mecasur",
        titulo: "Ayudante de taller",
        descripcion: "Apoyo general en el taller: desarmado, limpieza de piezas y orden de herramientas.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "14:00 - 18:00",
        habilidades_req: ["Mantenimiento industrial"],
        idiomas_req: [],
        sueldo_min: 4000,
        sueldo_max: 4500,
        estadoDemo: "PAUSADA",
        publicadaHaceDias: 15,
        cierraEnDias: 30,
    },

    // Sabores del Sureste (cuenta desactivada)
    {
        clave: "sabores-meseros",
        empresa: "sabores-sureste",
        titulo: "Meseros(as) para eventos",
        descripcion: "Servicio en banquetes de fin de semana: montaje, servicio de mesa y desmontaje.",
        tipo_contrato: "MEDIO_TIEMPO",
        modalidad: "PRESENCIAL",
        horario: "16:00 - 23:00",
        habilidades_req: ["Atención al cliente", "Buffet"],
        idiomas_req: [],
        sueldo_min: 2500,
        sueldo_max: 3500,
        estadoDemo: "CERRADA_DESACTIVADA",
        publicadaHaceDias: 30,
        cierraEnDias: 15,
    },
];
