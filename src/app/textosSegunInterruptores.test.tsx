// RN-GEN-01, DEC-090: el aviso de privacidad y los términos solo describen las funciones encendidas.
// DEC-093: y solo lo que Joby hace hoy.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import AvisoPrivacidadPage from "./aviso-de-privacidad/page";
import TerminosCondicionesPage from "./terminos-y-condiciones/page";

const texto = (pagina: () => React.ReactElement) => renderToStaticMarkup(pagina()).replace(/<[^>]+>/g, "");

function encender(valor: string | undefined) {
    for (const variable of ["INTERRUPTOR_CHAT", "INTERRUPTOR_COMUNIDAD", "INTERRUPTOR_ACREDITACIONES"]) vi.stubEnv(variable, valor);
}

const AVISO_IA = "Asistencia con inteligencia artificial";

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("textos legales según los interruptores (RN-GEN-01, DEC-090)", () => {
    it("DEC-090 con el chat, la comunidad y las acreditaciones apagados (por defecto) no los mencionan", () => {
        encender(undefined);
        const aviso = texto(AvisoPrivacidadPage);
        const terminos = texto(TerminosCondicionesPage);

        for (const frase of ["mensajería", "Mensajes directos", "chats", "moderación comunitaria", "Acreditar competencias"]) {
            expect(aviso).not.toContain(frase);
        }
        expect(aviso).toContain("los mensajes de sus respuestas a los postulantes");
        expect(aviso).toContain("ningún usuario puede ver postulaciones o documentos ajenos");
        for (const frase of ["chats", "Acreditar en tiempo y forma", "denuncia comunitaria"]) expect(terminos).not.toContain(frase);
        expect(terminos).toContain("en las postulaciones con empresas");
        expect(terminos).toContain("La plataforma cuenta con registro de auditoría.");
    });

    it("DEC-090 encendidos, los textos los describen como antes", () => {
        encender("true");
        const aviso = texto(AvisoPrivacidadPage);
        const terminos = texto(TerminosCondicionesPage);

        expect(aviso).toContain("Habilitar el canal de mensajería bidireccional seguro entre reclutadores y candidatos.");
        expect(aviso).toContain("Acreditar competencias profesionales y horas de estadía");
        expect(aviso).toContain("Garantizar la seguridad informática y moderación comunitaria de la plataforma.");
        expect(terminos).toContain("en las postulaciones y chats con empresas");
        expect(terminos).toContain("Acreditar en tiempo y forma las competencias de estadías concluidas.");
        expect(terminos).toContain("sistemas de denuncia comunitaria y registro de auditoría");
    });

    it("DEC-093 no prometen lo que Joby no hace: alertas, servicio social, ferias ni un directorio de talento", () => {
        encender("true");
        const textos = texto(AvisoPrivacidadPage) + texto(TerminosCondicionesPage);

        for (const frase of ["50%", "compatibilidad", "servicio social", "ferias de empleo", "directorio de talento", "TLS 1.3"]) {
            expect(textos).not.toContain(frase);
        }
    });

    it("DEC-093 el perfil público se describe como opcional y con las secciones apagadas", () => {
        const aviso = texto(AvisoPrivacidadPage);
        expect(aviso).toContain("Muestra tu nombre, foto, carrera, ubicación y biografía, y solo las demás secciones que elijas; todas vienen apagadas");
    });

    it("DEC-093 el domicilio es el de la UT Chetumal", () => {
        const aviso = texto(AvisoPrivacidadPage);
        expect(aviso).toContain("Av. Instituto Politécnico Nacional S/N, Lote 170, C.P. 77965");
        expect(aviso).not.toContain("Insurgentes");
    });

    it("DEC-060 DEC-093 con el CV con IA encendido nombran al proveedor de IA; apagado, no", () => {
        vi.stubEnv("INTERRUPTOR_CV_IA", "true");
        expect(texto(AvisoPrivacidadPage)).toContain(AVISO_IA);
        expect(texto(AvisoPrivacidadPage)).toContain("MiniMax");
        expect(texto(TerminosCondicionesPage)).toContain("Las sugerencias del CV con inteligencia artificial son orientativas");

        vi.stubEnv("IA_PROVEEDOR", "gemini");
        expect(texto(AvisoPrivacidadPage)).toContain("el proveedor de inteligencia artificial (Google Gemini)");

        vi.stubEnv("INTERRUPTOR_CV_IA", "apagado");
        expect(texto(AvisoPrivacidadPage)).not.toContain(AVISO_IA);
        expect(texto(AvisoPrivacidadPage)).not.toContain("MiniMax");
        expect(texto(AvisoPrivacidadPage)).not.toContain("Gemini");
        expect(texto(TerminosCondicionesPage)).not.toContain("inteligencia artificial");
    });

    it("DEC-085 DEC-093 los testimonios solo se mencionan encendidos", () => {
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", "true");
        expect(texto(AvisoPrivacidadPage)).toContain("con tu nombre y tu carrera, o solo con tu carrera si eliges publicarla de forma anónima");
        vi.stubEnv("INTERRUPTOR_TESTIMONIOS", undefined);
        expect(texto(AvisoPrivacidadPage)).not.toContain("Testimonios");
    });

    it("HZ-103 DEC-093 no promete que la empresa no vea el correo: el CV que recibe al postular puede traerlo", () => {
        const aviso = texto(AvisoPrivacidadPage);
        expect(aviso).toContain("y tu CV, con los datos que incluya. El correo y el teléfono de tu cuenta de Joby solo los ve si te selecciona");
    });

    it("DEC-094 la UT Chetumal es la responsable y las solicitudes ARCO van a su Unidad de Transparencia", () => {
        const aviso = texto(AvisoPrivacidadPage);
        expect(aviso).toContain("es la responsable del tratamiento de los datos personales que se recaban en Joby");
        expect(aviso).toContain("Ley de Protección de Datos Personales en Posesión de Sujetos Obligados para el Estado de Quintana Roo");
        expect(aviso).toContain("transparencia@utchetumal.edu.mx");
        for (const frase of ["Posesión de los Particulares", "privacidad@jobychetumal.online", "autoridad federal"]) expect(aviso).not.toContain(frase);
    });
});
