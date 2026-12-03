/*
 * Las postulaciones de la siembra. Cada una se arma con la misma historia de eventos que deja la app al pasar por sus
 * estados (RN-POS-*): creada por el estudiante, vista por la empresa, en revisión, seleccionada o no seleccionada, o
 * cancelada en los 5 minutos de gracia. Solo se postula quien tiene el perfil completo, a una vacante que en esa
 * fecha recibía postulaciones.
 *
 * Ximena (estudiante 1 de la demostración) tiene una en cada estado. Diego (estudiante 2) no tiene ninguna: se
 * postula en vivo.
 */

export type EstadoDemoPostulacion =
    | "ENVIADA"
    | "VISTA"
    | "EN_REVISION"
    | "ACEPTADA"
    /** «No seleccionada» por decisión de la empresa. */
    | "RECHAZADA"
    /** «No seleccionada» porque la empresa cerró la vacante (CANCELADA_EMPRESA). */
    | "RECHAZADA_CIERRE"
    | "CANCELADA";

export type PostulacionDemo = {
    estudiante: string;
    vacante: string;
    estadoDemo: EstadoDemoPostulacion;
    /** Hace cuántos días se postuló. */
    haceDias: number;
    /** Lo que escribió la empresa al seleccionar o al decidir; sin él va el texto predeterminado de Joby. */
    mensajeEmpresa?: string;
};

export const POSTULACIONES_DEMO: PostulacionDemo[] = [
    // Nodo Caribe Software: candidatos en todos los estados
    { estudiante: "ximena", vacante: "nodo-fullstack", estadoDemo: "EN_REVISION", haceDias: 12 },
    { estudiante: "andrea", vacante: "nodo-fullstack", estadoDemo: "VISTA", haceDias: 10 },
    { estudiante: "luis", vacante: "nodo-fullstack", estadoDemo: "ENVIADA", haceDias: 2 },
    { estudiante: "jesus", vacante: "nodo-fullstack", estadoDemo: "EN_REVISION", haceDias: 9 },
    {
        estudiante: "sergio",
        vacante: "nodo-fullstack",
        estadoDemo: "RECHAZADA",
        haceDias: 14,
        mensajeEmpresa: "Gracias por postularte. Buscamos un perfil con más experiencia en React; te invitamos a seguir nuestras vacantes.",
    },
    { estudiante: "karla", vacante: "nodo-fullstack", estadoDemo: "ENVIADA", haceDias: 1 },
    { estudiante: "ximena", vacante: "nodo-estadia-movil", estadoDemo: "VISTA", haceDias: 8 },
    {
        estudiante: "karla",
        vacante: "nodo-estadia-movil",
        estadoDemo: "ACEPTADA",
        haceDias: 11,
        mensajeEmpresa: "¡Nos gustó mucho tu proyecto con Kotlin! Te escribiremos esta semana para agendar una entrevista con el equipo.",
    },
    { estudiante: "luis", vacante: "nodo-estadia-movil", estadoDemo: "EN_REVISION", haceDias: 7 },
    {
        estudiante: "jesus",
        vacante: "nodo-qa",
        estadoDemo: "ACEPTADA",
        haceDias: 42,
        mensajeEmpresa: "Te queremos en el equipo de QA. Te llamaremos para acordar tu fecha de inicio.",
    },
    { estudiante: "andrea", vacante: "nodo-qa", estadoDemo: "RECHAZADA_CIERRE", haceDias: 41 },
    { estudiante: "ximena", vacante: "nodo-qa", estadoDemo: "RECHAZADA_CIERRE", haceDias: 40 },

    // Resto de Ximena: cancelada en la gracia, enviada y seleccionada
    { estudiante: "ximena", vacante: "frontera-admin", estadoDemo: "CANCELADA", haceDias: 6 },
    { estudiante: "ximena", vacante: "selva-redes", estadoDemo: "ENVIADA", haceDias: 2 },
    {
        estudiante: "ximena",
        vacante: "selva-estadia-web",
        estadoDemo: "ACEPTADA",
        haceDias: 9,
        mensajeEmpresa: "Hola, Ximena. Revisamos tu perfil y queremos que hagas tu estadía con nosotros. Te contactaremos por correo para la entrevista.",
    },

    // Cocina Raíz Maya
    { estudiante: "rodrigo", vacante: "raiz-cocinero", estadoDemo: "EN_REVISION", haceDias: 8 },
    { estudiante: "maria-jose", vacante: "raiz-cocinero", estadoDemo: "VISTA", haceDias: 6 },
    { estudiante: "maria-jose", vacante: "raiz-estadia", estadoDemo: "ENVIADA", haceDias: 3 },
    { estudiante: "fernanda", vacante: "raiz-estadia", estadoDemo: "VISTA", haceDias: 5 },
    { estudiante: "rodrigo", vacante: "raiz-mesero", estadoDemo: "RECHAZADA", haceDias: 30 },

    // Hotel Arrecife Azul
    { estudiante: "valeria", vacante: "arrecife-recepcion", estadoDemo: "ENVIADA", haceDias: 4 },
    { estudiante: "emilio", vacante: "arrecife-recepcion", estadoDemo: "VISTA", haceDias: 9 },
    { estudiante: "maria-jose", vacante: "arrecife-estadia-ayb", estadoDemo: "EN_REVISION", haceDias: 7 },
    { estudiante: "rodrigo", vacante: "arrecife-ayudante", estadoDemo: "RECHAZADA_CIERRE", haceDias: 20 },

    // Automatización Peninsular
    { estudiante: "oscar", vacante: "autopen-plc", estadoDemo: "EN_REVISION", haceDias: 15 },
    { estudiante: "alan", vacante: "autopen-plc", estadoDemo: "VISTA", haceDias: 13 },
    { estudiante: "alan", vacante: "autopen-estadia", estadoDemo: "ENVIADA", haceDias: 3 },
    { estudiante: "brenda", vacante: "autopen-estadia", estadoDemo: "VISTA", haceDias: 6 },

    // Mercadito Digital
    { estudiante: "valeria", vacante: "mercadito-cm", estadoDemo: "EN_REVISION", haceDias: 5 },
    { estudiante: "emilio", vacante: "mercadito-estadia", estadoDemo: "ENVIADA", haceDias: 4 },

    // Distribuidora Frontera Sur
    { estudiante: "emilio", vacante: "frontera-admin", estadoDemo: "EN_REVISION", haceDias: 11 },
    { estudiante: "paulina", vacante: "frontera-admin", estadoDemo: "VISTA", haceDias: 10 },
    {
        estudiante: "paulina",
        vacante: "frontera-estadia",
        estadoDemo: "ACEPTADA",
        haceDias: 7,
        mensajeEmpresa: "Tu tablero de ventas nos convenció. Te esperamos para platicar del proyecto de rutas.",
    },

    // Solaris Peninsular
    { estudiante: "oscar", vacante: "solaris-instalador", estadoDemo: "VISTA", haceDias: 12 },
    { estudiante: "brenda", vacante: "solaris-instalador", estadoDemo: "ENVIADA", haceDias: 2 },
    { estudiante: "alan", vacante: "solaris-estadia", estadoDemo: "RECHAZADA", haceDias: 40 },

    // Selva Telecom
    { estudiante: "sergio", vacante: "selva-redes", estadoDemo: "EN_REVISION", haceDias: 16 },
    { estudiante: "luis", vacante: "selva-estadia-web", estadoDemo: "VISTA", haceDias: 8 },

    // Pastelería Dulce Ceiba
    { estudiante: "fernanda", vacante: "ceiba-ayudante", estadoDemo: "EN_REVISION", haceDias: 9 },
    { estudiante: "fernanda", vacante: "ceiba-estadia", estadoDemo: "VISTA", haceDias: 6 },

    // Ruta Maya Viva y Cervecería Manatí
    { estudiante: "valeria", vacante: "ruta-ventas", estadoDemo: "VISTA", haceDias: 10 },
    { estudiante: "rodrigo", vacante: "manati-produccion", estadoDemo: "ENVIADA", haceDias: 3 },
];
