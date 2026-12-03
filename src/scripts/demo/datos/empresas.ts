/*
 * Las 20 empresas de la siembra de demostración (lote 14). Son inventadas: nombres, razones sociales, RFC,
 * contactos y teléfonos (con el prefijo 000, que no se asigna). No llevan sitio web para no apuntar a dominios reales, y
 * el correo es de un dominio `.invalid` (reservado, nunca existe): si la app le escribe, no le llega a nadie.
 * Cada una está en un estado de revisión y cumple lo que la app exige para llegar a él (ver `reglas.ts`).
 */

export type EstadoDemoEmpresa =
    | "APROBADA"
    | "PENDIENTE"
    | "REQUIERE_CAMBIOS"
    | "SIN_ENVIAR"
    | "SUSPENDIDA"
    | "RECHAZADA"
    | "DESACTIVADA";

export type EmpresaDemo = {
    clave: string;
    /** El correo de la cuenta; las dos de la demostración se pueden cambiar con `--cuentas`. */
    correo: string;
    nombre_comercial: string;
    razon_social: string;
    rfc: string;
    giro: string;
    descripcion: string | null;
    estado: string;
    municipio: string;
    contacto: { nombre: string; apellidoPaterno: string; apellidoMaterno: string | null; cargo: string; telefono: string };
    /** Colores del logo y del banner (fondo, texto). */
    colores: [string, string];
    /** Iniciales o texto corto del logo. */
    sigla: string;
    estadoDemo: EstadoDemoEmpresa;
    /** Hace cuántos días se registró. */
    registradaHaceDias: number;
    /** El motivo que escribió la escuela (correcciones, rechazo, suspensión o desactivación). */
    motivo?: string;
    /** Una de las dos cuentas para exponer. */
    demo?: "empresa1" | "empresa2";
};

export const EMPRESAS_DEMO: EmpresaDemo[] = [
    {
        clave: "nodo-caribe",
        correo: "talento@nodocaribe-demo.invalid",
        nombre_comercial: "Nodo Caribe Software",
        razon_social: "Nodo Caribe Desarrollo de Software S.A. de C.V.",
        rfc: "NCD190314KQ2",
        giro: "Desarrollo de software",
        descripcion:
            "Somos un equipo de 25 personas que desarrolla aplicaciones web y móviles para hoteles, comercios y dependencias del sureste. Trabajamos con metodologías ágiles, revisiones de código y mentoría para quien empieza. Desde Chetumal atendemos clientes de toda la Península de Yucatán.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Mariana", apellidoPaterno: "Chablé", apellidoMaterno: "Ortiz", cargo: "Coordinadora de Talento", telefono: "9830001201" },
        colores: ["#0F4C5C", "#F4D35E"],
        sigla: "NC",
        estadoDemo: "APROBADA",
        registradaHaceDias: 70,
        demo: "empresa1",
    },
    {
        clave: "raiz-maya",
        correo: "rh@cocinaraizmaya-demo.invalid",
        nombre_comercial: "Cocina Raíz Maya",
        razon_social: "Alimentos Raíz Maya S. de R.L. de C.V.",
        rfc: "ARM170822LB5",
        giro: "Restaurante de cocina regional",
        descripcion:
            "Restaurante de cocina yucateca y quintanarroense en el centro de Chetumal. Preparamos cochinita, relleno negro y pescado tikin xic con recetas familiares e ingredientes de productores locales. Buscamos gente que quiera aprender cocina regional en un equipo con buen ambiente.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Gilberto", apellidoPaterno: "Poot", apellidoMaterno: "Canché", cargo: "Chef ejecutivo", telefono: "9830001202" },
        colores: ["#7A2E1D", "#F2C14E"],
        sigla: "RM",
        estadoDemo: "APROBADA",
        registradaHaceDias: 64,
    },
    {
        clave: "arrecife-azul",
        correo: "capitalhumano@arrecifeazul-demo.invalid",
        nombre_comercial: "Hotel Arrecife Azul",
        razon_social: "Operadora Hotelera Arrecife Azul S.A. de C.V.",
        rfc: "OHA150605MT7",
        giro: "Hotel",
        descripcion:
            "Hotel de 48 habitaciones frente a la laguna de Bacalar, con restaurante, bar y actividades acuáticas. Nos importa el servicio cálido y el cuidado de la laguna. Ofrecemos capacitación en recepción, alimentos y bebidas y ama de llaves.",
        estado: "Quintana Roo",
        municipio: "Bacalar",
        contacto: { nombre: "Laura", apellidoPaterno: "Villanueva", apellidoMaterno: "Pech", cargo: "Gerente de Capital Humano", telefono: "9830001203" },
        colores: ["#1D4E89", "#7FD1E8"],
        sigla: "AA",
        estadoDemo: "APROBADA",
        registradaHaceDias: 60,
    },
    {
        clave: "autopen",
        correo: "reclutamiento@autopeninsular-demo.invalid",
        nombre_comercial: "Automatización Peninsular",
        razon_social: "Automatización y Control Peninsular S.A. de C.V.",
        rfc: "ACP160118RS4",
        giro: "Automatización industrial",
        descripcion:
            "Integramos sistemas de control con PLC, variadores y sensores para ingenios, plantas purificadoras y empacadoras de la región. Damos mantenimiento preventivo y correctivo a líneas de producción. Nuestro equipo técnico combina experiencia en campo con formación continua.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Raúl", apellidoPaterno: "Interián", apellidoMaterno: "Sosa", cargo: "Jefe de Ingeniería", telefono: "9830001204" },
        colores: ["#2F3E46", "#F77F00"],
        sigla: "AP",
        estadoDemo: "APROBADA",
        registradaHaceDias: 58,
    },
    {
        clave: "mercadito-digital",
        correo: "equipo@mercaditodigital-demo.invalid",
        nombre_comercial: "Mercadito Digital",
        razon_social: "Mercadito Digital Agencia Creativa S.C.",
        rfc: "MDA200710HJ1",
        giro: "Agencia de mercadotecnia digital",
        descripcion:
            "Agencia de mercadotecnia digital en Cancún. Llevamos redes sociales, campañas pagadas, fotografía de producto y sitios web para restaurantes, hoteles y comercios locales. Somos un equipo joven que mide resultados y comparte lo que aprende.",
        estado: "Quintana Roo",
        municipio: "Benito Juárez",
        contacto: { nombre: "Sofía", apellidoPaterno: "Ancona", apellidoMaterno: null, cargo: "Directora de Cuentas", telefono: "9980001205" },
        colores: ["#E63946", "#FFFFFF"],
        sigla: "MD",
        estadoDemo: "APROBADA",
        registradaHaceDias: 55,
    },
    {
        clave: "grano-sur",
        correo: "hola@granodelsur-demo.invalid",
        nombre_comercial: "Café Grano del Sur",
        razon_social: "Grano del Sur Cafetería S. de R.L. de C.V.",
        rfc: "GSC210402PX8",
        giro: "Cafetería de especialidad",
        descripcion:
            "Cafetería de especialidad con tostador propio. Trabajamos café de pequeños productores de Chiapas y Veracruz, y preparamos pan dulce cada mañana. Tenemos dos sucursales en Chetumal y abrimos una tercera el próximo año.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Andrés", apellidoPaterno: "Medina", apellidoMaterno: "Uc", cargo: "Socio fundador", telefono: "9830001206" },
        colores: ["#4A2C2A", "#E9C46A"],
        sigla: "GS",
        estadoDemo: "APROBADA",
        registradaHaceDias: 40,
        demo: "empresa2",
    },
    {
        clave: "frontera-sur",
        correo: "rh@distfronterasur-demo.invalid",
        nombre_comercial: "Distribuidora Frontera Sur",
        razon_social: "Distribuidora Comercial Frontera Sur S.A. de C.V.",
        rfc: "DCF140930AB6",
        giro: "Distribución y logística",
        descripcion:
            "Distribuimos abarrotes, productos de limpieza y bebidas a más de 400 tiendas de Othón P. Blanco y Bacalar. Contamos con almacén propio, flota de reparto y un área comercial que atiende a mayoristas y minoristas.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Héctor", apellidoPaterno: "Cauich", apellidoMaterno: "Balam", cargo: "Gerente Administrativo", telefono: "9830001207" },
        colores: ["#264653", "#2A9D8F"],
        sigla: "FS",
        estadoDemo: "APROBADA",
        registradaHaceDias: 52,
    },
    {
        clave: "solaris",
        correo: "contacto@solarispeninsular-demo.invalid",
        nombre_comercial: "Solaris Peninsular",
        razon_social: "Energías Solaris Peninsular S.A.P.I. de C.V.",
        rfc: "ESP180226QW3",
        giro: "Energía solar",
        descripcion:
            "Diseñamos e instalamos sistemas fotovoltaicos para casas, comercios y hoteles en Quintana Roo. Hacemos el estudio de consumo, la ingeniería, la instalación y el trámite de interconexión. Llevamos más de 600 sistemas instalados.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Paola", apellidoPaterno: "Herrera", apellidoMaterno: "Kú", cargo: "Coordinadora de Proyectos", telefono: "9830001208" },
        colores: ["#F4A261", "#1B263B"],
        sigla: "SP",
        estadoDemo: "APROBADA",
        registradaHaceDias: 66,
    },
    {
        clave: "selva-telecom",
        correo: "talento@selvatelecom-demo.invalid",
        nombre_comercial: "Selva Telecom",
        razon_social: "Telecomunicaciones Selva Maya S.A. de C.V.",
        rfc: "TSM170509ZE2",
        giro: "Proveedor de internet",
        descripcion:
            "Llevamos internet inalámbrico y por fibra a comunidades de la zona maya de Quintana Roo. Instalamos torres, enlaces y redes locales, y damos soporte a escuelas y negocios. Creemos que la conectividad abre oportunidades.",
        estado: "Quintana Roo",
        municipio: "Felipe Carrillo Puerto",
        contacto: { nombre: "Jorge", apellidoPaterno: "May", apellidoMaterno: "Tun", cargo: "Gerente de Operaciones", telefono: "9830001209" },
        colores: ["#2D6A4F", "#D8F3DC"],
        sigla: "ST",
        estadoDemo: "APROBADA",
        registradaHaceDias: 48,
    },
    {
        clave: "dulce-ceiba",
        correo: "pedidos@dulceceiba-demo.invalid",
        nombre_comercial: "Pastelería Dulce Ceiba",
        razon_social: "Repostería Dulce Ceiba S. de R.L. de C.V.",
        rfc: "RDC190817TT9",
        giro: "Pastelería y repostería",
        descripcion:
            "Pastelería artesanal con 12 años en Chetumal. Hacemos pasteles para eventos, pan de temporada y postres para restaurantes. En nuestro obrador aprenderás técnicas de repostería fina, decoración y control de producción.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Elena", apellidoPaterno: "Rosado", apellidoMaterno: "Can", cargo: "Propietaria", telefono: "9830001210" },
        colores: ["#FFAFCC", "#6D2E46"],
        sigla: "DC",
        estadoDemo: "APROBADA",
        registradaHaceDias: 45,
    },
    {
        clave: "mecasur",
        correo: "taller@mecasur-demo.invalid",
        nombre_comercial: "Taller MecaSur",
        razon_social: "Servicios Mecánicos del Sur S.A. de C.V.",
        rfc: "SMS130411GH5",
        giro: "Mantenimiento de maquinaria",
        descripcion:
            "Taller de mantenimiento de maquinaria agrícola y vehículos de carga. Hacemos diagnóstico electrónico, reparación de motores diésel y sistemas hidráulicos.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Rodolfo", apellidoPaterno: "Aké", apellidoMaterno: "Chi", cargo: "Gerente", telefono: "9830001211" },
        colores: ["#3D405B", "#E07A5F"],
        sigla: "MS",
        estadoDemo: "SUSPENDIDA",
        registradaHaceDias: 50,
        motivo:
            "Varios estudiantes reportaron que, al entrevistarse, se les pidió pagar un curso de capacitación para ser contratados. Joby no permite cobros a los candidatos. La cuenta queda suspendida mientras Vinculación lo revisa con la empresa.",
    },
    {
        clave: "ruta-maya",
        correo: "ventas@rutamayaviva-demo.invalid",
        nombre_comercial: "Ruta Maya Viva",
        razon_social: "Ruta Maya Viva Turismo S.A. de C.V.",
        rfc: "RMV180120KL4",
        giro: "Agencia de viajes",
        descripcion:
            "Agencia de turismo de naturaleza y cultura en Bacalar. Organizamos recorridos a zonas arqueológicas, cenotes y la Reserva de Sian Ka'an con guías locales. Vendemos en línea y en mostrador a visitantes nacionales y extranjeros.",
        estado: "Quintana Roo",
        municipio: "Bacalar",
        contacto: { nombre: "Fernanda", apellidoPaterno: "Tzuc", apellidoMaterno: "Ramos", cargo: "Gerente Comercial", telefono: "9830001212" },
        colores: ["#386641", "#F2E8CF"],
        sigla: "RV",
        estadoDemo: "APROBADA",
        registradaHaceDias: 44,
    },
    {
        clave: "ceiba-contadores",
        correo: "despacho@ceibacontadores-demo.invalid",
        nombre_comercial: "Ceiba Contadores",
        razon_social: "Ceiba Contadores y Asociados S.C.",
        rfc: "CCA120305MN1",
        giro: "Despacho contable",
        descripcion:
            "Despacho de contabilidad, nóminas e impuestos para pequeñas y medianas empresas de Chetumal. Acompañamos a nuestros clientes en su contabilidad electrónica y en la planeación financiera de su negocio.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Ricardo", apellidoPaterno: "Pacheco", apellidoMaterno: "Dzib", cargo: "Socio director", telefono: "9830001213" },
        colores: ["#5E548E", "#E0B1CB"],
        sigla: "CC",
        estadoDemo: "REQUIERE_CAMBIOS",
        registradaHaceDias: 20,
        motivo:
            "La razón social registrada no coincide con la de la Constancia de Situación Fiscal. Corrígela para que sea idéntica y vuelve a subir la constancia.",
    },
    {
        clave: "cerveceria-manati",
        correo: "rh@cerveceriamanati-demo.invalid",
        nombre_comercial: "Cervecería Manatí",
        razon_social: "Cervecería Artesanal Manatí S. de R.L. de C.V.",
        rfc: "CAM190928PO2",
        giro: "Cervecería artesanal",
        descripcion:
            "Cervecería artesanal de Chetumal. Elaboramos cervezas de estilo con ingredientes de la región, como miel melipona y chile habanero, y tenemos una taberna con cocina. Vendemos en restaurantes y tiendas de toda la Península.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Iván", apellidoPaterno: "Castillo", apellidoMaterno: "Moo", cargo: "Jefe de Producción", telefono: "9830001214" },
        colores: ["#BC6C25", "#FEFAE0"],
        sigla: "CM",
        estadoDemo: "APROBADA",
        registradaHaceDias: 42,
    },
    {
        clave: "aprende-sur",
        correo: "equipo@aprendesur-demo.invalid",
        nombre_comercial: "Aprende Sur",
        razon_social: "Aprende Sur Tecnología Educativa S.A.P.I. de C.V.",
        rfc: "AST220114CV7",
        giro: "Tecnología educativa",
        descripcion:
            "Plataforma de cursos en línea para preparatorias del sureste. Creamos contenidos, ejercicios interactivos y reportes para docentes. Somos una empresa nueva y buscamos crecer con talento local.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Valeria", apellidoPaterno: "Cetina", apellidoMaterno: "Ek", cargo: "Directora de Operaciones", telefono: "9830001215" },
        colores: ["#3A86FF", "#FFFFFF"],
        sigla: "AS",
        estadoDemo: "PENDIENTE",
        registradaHaceDias: 6,
    },
    {
        clave: "ola-cozumel",
        correo: "rh@hotelolacozumel-demo.invalid",
        nombre_comercial: "Hotel Boutique Ola Cozumel",
        razon_social: "Hotelera Ola Cozumel S.A. de C.V.",
        rfc: "HOC160716RT8",
        giro: "Hotel boutique",
        descripcion:
            "Hotel boutique de 22 habitaciones en Cozumel, con restaurante de cocina del mar y centro de buceo. Cuidamos cada detalle de la estancia. Ofrecemos hospedaje a quien haga su estadía con nosotros.",
        estado: "Quintana Roo",
        municipio: "Cozumel",
        contacto: { nombre: "Claudia", apellidoPaterno: "Novelo", apellidoMaterno: "Pat", cargo: "Gerente General", telefono: "9870001216" },
        colores: ["#023E8A", "#90E0EF"],
        sigla: "OC",
        estadoDemo: "APROBADA",
        registradaHaceDias: 38,
    },
    {
        clave: "robotica-kids",
        correo: "contacto@roboticakids-demo.invalid",
        nombre_comercial: "Robótica Kids Chetumal",
        razon_social: "Educación en Robótica del Caribe S.C.",
        rfc: "ERC210823BN5",
        giro: "Educación en robótica",
        descripcion:
            "Academia de robótica y programación para niñas y niños de 6 a 15 años. Damos talleres por las tardes y cursos de verano, y llevamos equipos a competencias nacionales. Buscamos instructores con ganas de enseñar.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Daniel", apellidoPaterno: "Góngora", apellidoMaterno: "Xool", cargo: "Fundador", telefono: "9830001217" },
        colores: ["#FFBE0B", "#3A0CA3"],
        sigla: "RK",
        estadoDemo: "PENDIENTE",
        registradaHaceDias: 4,
    },
    {
        clave: "sabores-sureste",
        correo: "eventos@saboressureste-demo.invalid",
        nombre_comercial: "Sabores del Sureste Banquetes",
        razon_social: "Banquetes Sabores del Sureste S. de R.L. de C.V.",
        rfc: "BSS150202DF3",
        giro: "Banquetes y catering",
        descripcion:
            "Servicio de banquetes para bodas, graduaciones y eventos empresariales en el sur de Quintana Roo. Montamos cocina en sitio y menús de cocina regional e internacional.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Martha", apellidoPaterno: "Uicab", apellidoMaterno: "Lara", cargo: "Directora", telefono: "9830001218" },
        colores: ["#9D0208", "#FFBA08"],
        sigla: "SS",
        estadoDemo: "DESACTIVADA",
        registradaHaceDias: 68,
        motivo: "La empresa pidió dar de baja su cuenta porque cerró el negocio.",
    },
    {
        clave: "artesania-viva",
        correo: "tienda@artesaniaviva-demo.invalid",
        nombre_comercial: "Artesanía Viva Bacalar",
        razon_social: "Artesanía Viva Comercializadora S. de R.L. de C.V.",
        rfc: "AVC230301WE6",
        giro: "Comercio de artesanías",
        descripcion: null,
        estado: "Quintana Roo",
        municipio: "Bacalar",
        contacto: { nombre: "Rosa", apellidoPaterno: "Kumul", apellidoMaterno: null, cargo: "Encargada de tienda", telefono: "9830001219" },
        colores: ["#BB3E03", "#E9D8A6"],
        sigla: "AV",
        estadoDemo: "SIN_ENVIAR",
        registradaHaceDias: 2,
    },
    {
        clave: "exito-total",
        correo: "oportunidades@exitototal-demo.invalid",
        nombre_comercial: "Oportunidad Éxito Total",
        razon_social: "Comercializadora Éxito Total S.A. de C.V.",
        rfc: "CET200101XX1",
        giro: "Venta por catálogo",
        descripcion:
            "Gana dinero desde casa vendiendo nuestros productos por catálogo. Forma tu propio equipo de vendedores y alcanza la libertad financiera. Inscríbete con tu kit de inicio.",
        estado: "Quintana Roo",
        municipio: "Othón P. Blanco",
        contacto: { nombre: "Óscar", apellidoPaterno: "Ruiz", apellidoMaterno: null, cargo: "Líder de zona", telefono: "9830001220" },
        colores: ["#FFD60A", "#000814"],
        sigla: "ET",
        estadoDemo: "RECHAZADA",
        registradaHaceDias: 26,
        motivo:
            "Las vacantes que propone requieren comprar un kit de inicio. Joby no permite ofertas que cobren a los estudiantes ni esquemas de venta multinivel.",
    },
];
