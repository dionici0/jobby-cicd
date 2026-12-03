/*
 * El muro de la comunidad (DEC-096, DEC-097: un muro general, sin seguir ni conexiones). Publican las empresas aprobadas
 * y los estudiantes con presencia en la comunidad; los mismos comentan y reaccionan. Hay un reporte pendiente para que
 * la escuela lo resuelva en la demostración.
 *
 * Los autores se escriben «estudiante:<clave>» o «empresa:<clave>».
 */

import type { TipoReporte } from "@prisma/client";

export type AutorDemo = `estudiante:${string}` | `empresa:${string}`;

export type ComentarioDemo = {
    /** Solo hace falta para reportarlo. */
    clave?: string;
    autor: AutorDemo;
    contenido: string;
    haceHoras: number;
    respuestas?: ComentarioDemo[];
};

export type PublicacionDemo = {
    clave: string;
    autor: AutorDemo;
    contenido: string;
    /** Solo en las de empresa: una vacante abierta suya. */
    vacante?: string;
    haceHoras: number;
    reacciones: AutorDemo[];
    comentarios: ComentarioDemo[];
};

export type ReporteDemo = {
    comentario: string;
    denunciante: AutorDemo;
    tipo: TipoReporte;
    motivo: string;
    haceHoras: number;
};

export const PUBLICACIONES_DEMO: PublicacionDemo[] = [
    {
        clave: "nodo-fullstack",
        autor: "empresa:nodo-caribe",
        contenido:
            "¡Seguimos creciendo! 🚀 Buscamos dos desarrolladores Full Stack junior para el equipo de sistemas hoteleros. Si te gusta React y quieres aprender con mentoría, postúlate desde Joby.",
        vacante: "nodo-fullstack",
        haceHoras: 300,
        reacciones: ["estudiante:ximena", "estudiante:andrea", "estudiante:luis", "estudiante:jesus", "estudiante:diego", "empresa:mercadito-digital"],
        comentarios: [
            {
                autor: "estudiante:luis",
                contenido: "¿La modalidad híbrida cuántos días es en oficina?",
                haceHoras: 290,
                respuestas: [
                    {
                        autor: "empresa:nodo-caribe",
                        contenido: "Hola, Luis. Son dos días a la semana en la oficina de Chetumal; el resto es remoto.",
                        haceHoras: 286,
                    },
                ],
            },
            { autor: "estudiante:andrea", contenido: "¡Listo, ya me postulé! Gracias por compartir.", haceHoras: 240 },
        ],
    },
    {
        clave: "ximena-estadia",
        autor: "estudiante:ximena",
        contenido:
            "Terminé mi agenda de citas para consultorios con React y Node.js 🎉 Fue mi primer proyecto con recordatorios por correo. Ahora busco estadía en desarrollo web; cualquier consejo es bienvenido.",
        haceHoras: 200,
        reacciones: ["estudiante:andrea", "estudiante:diego", "estudiante:sergio", "empresa:nodo-caribe", "empresa:selva-telecom"],
        comentarios: [
            {
                autor: "estudiante:sergio",
                contenido: "¡Felicidades! Súbelo a tu perfil con capturas, a las empresas les ayuda mucho ver el proyecto.",
                haceHoras: 195,
            },
            {
                autor: "empresa:selva-telecom",
                contenido: "Muy buen proyecto, Ximena. Revisa nuestra vacante de estadía en desarrollo web.",
                haceHoras: 190,
                respuestas: [{ autor: "estudiante:ximena", contenido: "¡Muchas gracias! Ya me postulé 😊", haceHoras: 185 }],
            },
        ],
    },
    {
        clave: "raiz-temporada",
        autor: "empresa:raiz-maya",
        contenido:
            "Esta temporada abrimos lugar en cocina para quien ame la comida yucateca. Cochinita, relleno negro y mucho sazón. Te capacitamos con nuestro chef 👨‍🍳",
        vacante: "raiz-cocinero",
        haceHoras: 230,
        reacciones: ["estudiante:maria-jose", "estudiante:fernanda", "empresa:dulce-ceiba"],
        comentarios: [
            { autor: "estudiante:maria-jose", contenido: "¡Me encanta su relleno negro! Ya mandé mi postulación.", haceHoras: 220 },
        ],
    },
    {
        clave: "alan-banda",
        autor: "estudiante:alan",
        contenido:
            "Les comparto la banda transportadora con clasificación por color que hicimos en Mecatrónica: PLC, sensores y una pantalla HMI para el operador. ¡Ya funciona!",
        haceHoras: 180,
        reacciones: ["estudiante:brenda", "estudiante:luis", "empresa:autopen"],
        comentarios: [
            {
                autor: "empresa:autopen",
                contenido: "¡Excelente trabajo! Justo buscamos perfiles con PLC para estadía. Échale un ojo a nuestras vacantes.",
                haceHoras: 175,
            },
            { autor: "estudiante:brenda", contenido: "Quedó increíble, ¿qué PLC usaron?", haceHoras: 170 },
        ],
    },
    {
        clave: "arrecife-recepcion",
        autor: "empresa:arrecife-azul",
        contenido:
            "Buscamos recepcionista bilingüe para nuestro hotel frente a la laguna de Bacalar 🌊 Si te gusta atender a viajeros de todo el mundo, esta vacante es para ti.",
        vacante: "arrecife-recepcion",
        haceHoras: 160,
        reacciones: ["estudiante:valeria", "empresa:ola-cozumel"],
        comentarios: [],
    },
    {
        clave: "valeria-consejo",
        autor: "estudiante:valeria",
        contenido:
            "Tip para quienes buscan su primera estadía: pongan en su perfil resultados con números (seguidores, ventas, tiempo ahorrado). En dos entrevistas me preguntaron justo por eso.",
        haceHoras: 140,
        reacciones: ["estudiante:ximena", "estudiante:maria-jose", "estudiante:fernanda", "estudiante:diego", "empresa:mercadito-digital"],
        comentarios: [
            { autor: "empresa:mercadito-digital", contenido: "Totalmente de acuerdo. Nos ayuda mucho a decidir.", haceHoras: 130 },
            {
                clave: "comentario-reportado",
                autor: "estudiante:luis",
                contenido: "Hago tareas y proyectos por $200, mándenme mensaje y les paso mi WhatsApp 📲",
                haceHoras: 50,
            },
        ],
    },
    {
        clave: "mercadito-cm",
        autor: "empresa:mercadito-digital",
        contenido:
            "¿Te la vives en redes sociales? 📱 Buscamos community manager para llevar las cuentas de nuestros clientes. Trabajo híbrido en Cancún.",
        vacante: "mercadito-cm",
        haceHoras: 120,
        reacciones: ["estudiante:valeria"],
        comentarios: [],
    },
    {
        clave: "fernanda-pan",
        autor: "estudiante:fernanda",
        contenido:
            "Hoy horneamos pan de muerto en el taller de panadería 🍞💀 Ya casi termino Gastronomía y quiero especializarme en repostería fina.",
        haceHoras: 110,
        reacciones: ["estudiante:maria-jose", "empresa:dulce-ceiba", "empresa:raiz-maya"],
        comentarios: [
            {
                autor: "empresa:dulce-ceiba",
                contenido: "¡Se ve delicioso! Tenemos vacante de estadía en panadería, te esperamos.",
                haceHoras: 100,
            },
        ],
    },
    {
        clave: "solaris-curso",
        autor: "empresa:solaris",
        contenido:
            "Gracias a quienes vinieron a la plática sobre energía solar en la UT ☀️ Seguimos buscando técnicos instaladores; te capacitamos y certificamos.",
        vacante: "solaris-instalador",
        haceHoras: 96,
        reacciones: ["estudiante:brenda", "estudiante:alan"],
        comentarios: [],
    },
    {
        clave: "diego-app",
        autor: "estudiante:diego",
        contenido:
            "Hice una app para consultar las rutas de camiones de Chetumal sin internet 🚌 Todavía le falta, pero ya la usan algunos compañeros. ¿Qué ruta le agrego primero?",
        haceHoras: 72,
        reacciones: ["estudiante:ximena", "estudiante:luis", "estudiante:sergio", "estudiante:andrea"],
        comentarios: [
            { autor: "estudiante:ximena", contenido: "¡La de la UT, por favor! 😂", haceHoras: 70 },
            { autor: "estudiante:sergio", contenido: "Muy útil. Si necesitas ayuda con el despliegue, avísame.", haceHoras: 66 },
        ],
    },
    {
        clave: "selva-redes",
        autor: "empresa:selva-telecom",
        contenido:
            "Llevamos internet a comunidades de la zona maya 📡 Buscamos técnico de soporte de redes con ganas de viajar y aprender.",
        vacante: "selva-redes",
        haceHoras: 60,
        reacciones: ["estudiante:sergio"],
        comentarios: [],
    },
    {
        clave: "ola-chef",
        autor: "empresa:ola-cozumel",
        contenido: "Nuestro restaurante busca chef de partida para pescados y mariscos 🐟 Trabaja frente al mar en Cozumel.",
        vacante: "ola-chef",
        haceHoras: 40,
        reacciones: ["estudiante:maria-jose"],
        comentarios: [],
    },
    {
        clave: "andrea-docker",
        autor: "estudiante:andrea",
        contenido:
            "Por fin entendí Docker 🐳 Mi API de inventarios ya se despliega con un solo comando. Si alguien de la UT quiere un mini taller, armamos uno.",
        haceHoras: 30,
        reacciones: ["estudiante:ximena", "estudiante:jesus", "estudiante:diego"],
        comentarios: [{ autor: "estudiante:jesus", contenido: "¡Yo me apunto al taller!", haceHoras: 26 }],
    },
    {
        clave: "grano-cata",
        autor: "empresa:grano-sur",
        contenido:
            "Este sábado hay cata de café de Chiapas en nuestra cafetería ☕ Si estudias Gastronomía y te interesa el barismo, ¡acompáñanos!",
        haceHoras: 20,
        reacciones: ["estudiante:fernanda", "estudiante:maria-jose"],
        comentarios: [],
    },
    {
        clave: "jesus-qa",
        autor: "estudiante:jesus",
        contenido:
            "Primer mes como practicante de QA en Nodo Caribe ✅ Ya automaticé las pruebas del flujo de pagos. Gracias a Joby por la oportunidad.",
        haceHoras: 8,
        reacciones: ["estudiante:andrea", "estudiante:ximena", "empresa:nodo-caribe"],
        comentarios: [{ autor: "empresa:nodo-caribe", contenido: "¡Qué gusto tenerte en el equipo, Jesús!", haceHoras: 6 }],
    },
];

export const REPORTE_DEMO: ReporteDemo = {
    comentario: "comentario-reportado",
    denunciante: "estudiante:valeria",
    tipo: "SPAM",
    motivo: "Ofrece hacer tareas a cambio de dinero en una publicación de consejos.",
    haceHoras: 40,
};
