import { describe, expect, it } from "vitest";
import { DATOS_DEMO, cierreVacante, lineaEmpresa, perfilCompleto, revisarDatos, type DatosDemo } from "./reglas";

/** Una copia de los datos con un cambio, para ver que la regla lo detecta. */
function con(cambio: (datos: DatosDemo) => void): string[] {
    const copia = structuredClone(DATOS_DEMO);
    cambio(copia);
    return revisarDatos(copia);
}

const empresa = (d: DatosDemo, clave: string) => d.empresas.find((e) => e.clave === clave)!;
const vacante = (d: DatosDemo, clave: string) => d.vacantes.find((v) => v.clave === clave)!;
const estudiante = (d: DatosDemo, clave: string) => d.estudiantes.find((e) => e.clave === clave)!;

describe("siembra de demostración · reglas de los datos (lote 14)", () => {
    it("los datos del lote cumplen todas las reglas", () => {
        expect(revisarDatos()).toEqual([]);
    });

    it("tiene las 20 empresas en todos los estados de revisión y las cinco cuentas para exponer", () => {
        const estados = new Set(DATOS_DEMO.empresas.map((e) => e.estadoDemo));
        expect(DATOS_DEMO.empresas).toHaveLength(20);
        expect([...estados].sort()).toEqual(["APROBADA", "DESACTIVADA", "PENDIENTE", "RECHAZADA", "REQUIERE_CAMBIOS", "SIN_ENVIAR", "SUSPENDIDA"]);
        expect(DATOS_DEMO.empresas.filter((e) => e.demo).map((e) => e.demo).sort()).toEqual(["empresa1", "empresa2"]);
        expect(DATOS_DEMO.estudiantes.filter((e) => e.demo).map((e) => e.demo).sort()).toEqual(["estudiante1", "estudiante2"]);
    });

    it("ningún correo inventado puede llegarle a alguien", () => {
        expect(con((d) => { empresa(d, "raiz-maya").correo = "rh@cocinaraizmaya.mx"; })).toContain("Empresa raiz-maya: el correo debe ser de un dominio .invalid");
        expect(con((d) => { estudiante(d, "andrea").correo = "andrea.medina@utchetumal.edu.mx"; })).toContain("Estudiante andrea: el correo debe ser de un dominio .invalid");
    });

    it("detecta un RFC inválido, un teléfono de empresa que no es de 10 dígitos y un municipio fuera del catálogo", () => {
        const problemas = con((d) => {
            empresa(d, "solaris").rfc = "SOL12";
            empresa(d, "solaris").contacto.telefono = "983 000 1208";
            empresa(d, "solaris").municipio = "Mérida";
        });
        expect(problemas).toEqual(expect.arrayContaining([
            "Empresa solaris: RFC inválido",
            "Empresa solaris: el teléfono debe tener 10 dígitos",
            "Empresa solaris: municipio fuera del catálogo",
        ]));
    });

    it("una vacante no se publica antes de aprobar a la empresa ni con la fecha límite a más de 90 días", () => {
        const problemas = con((d) => {
            vacante(d, "grano-barista").publicadaHaceDias = 39;
            vacante(d, "nodo-fullstack").cierraEnDias = 80;
        });
        expect(problemas).toContain("Vacante grano-barista: se publicó antes de aprobar a la empresa");
        expect(problemas).toContain("Vacante nodo-fullstack: la fecha límite debe quedar de 1 a 90 días después de publicarla");
    });

    it("el horario sigue el formato del formulario y las habilidades vienen del catálogo", () => {
        const problemas = con((d) => {
            vacante(d, "raiz-mesero").horario = "Fines de semana";
            vacante(d, "raiz-mesero").habilidades_req.push("Malabares");
        });
        expect(problemas).toContain("Vacante raiz-mesero: el horario debe ser «HH:mm - HH:mm»");
        expect(problemas).toContain("Vacante raiz-mesero: «Malabares» no está en el catálogo");
    });

    it("una abierta no vence alrededor de la presentación y una vencida tiene la fecha en el pasado", () => {
        const problemas = con((d) => {
            vacante(d, "ola-chef").cierraEnDias = 5;
            vacante(d, "raiz-mesero").cierraEnDias = 3;
        });
        expect(problemas).toContain("Vacante ola-chef: una abierta o pausada debe cerrar en 20 días o más");
        expect(problemas).toContain("Vacante raiz-mesero: una vencida tiene la fecha límite en el pasado");
    });

    it("solo se postula quien tiene el perfil completo, después de registrarse y mientras la vacante recibía postulaciones", () => {
        const problemas = con((d) => {
            d.postulaciones.push({ estudiante: "kevin", vacante: "nodo-fullstack", estadoDemo: "ENVIADA", haceDias: 5 });
            d.postulaciones.push({ estudiante: "brenda", vacante: "raiz-mesero", estadoDemo: "VISTA", haceDias: 2 });
        });
        expect(problemas).toContain("Postulación kevin→nodo-fullstack: solo se postula quien tiene el perfil completo y la cuenta activa");
        expect(problemas).toContain("Postulación kevin→nodo-fullstack: se postuló antes de registrarse");
        expect(problemas).toContain("Postulación brenda→raiz-mesero: se postuló después de la fecha límite");
        expect(problemas).toContain("Postulación brenda→raiz-mesero: una pendiente solo en una vacante abierta o pausada");
    });

    it("seleccionar exige el mensaje de la empresa y el estudiante 2 llega sin postulaciones", () => {
        const problemas = con((d) => {
            delete d.postulaciones.find((p) => p.estadoDemo === "ACEPTADA")!.mensajeEmpresa;
            d.postulaciones.push({ estudiante: "diego", vacante: "nodo-estadia-movil", estadoDemo: "ENVIADA", haceDias: 2 });
        });
        expect(problemas.some((p) => p.endsWith("seleccionar exige el mensaje de la empresa"))).toBe(true);
        expect(problemas).toContain("El estudiante 2 de la demostración se postula en vivo: no lleva postulaciones");
    });

    it("en la comunidad solo participan las empresas aprobadas y los estudiantes con presencia", () => {
        const problemas = con((d) => {
            d.publicaciones[0].reacciones.push("empresa:mecasur", "estudiante:kevin");
            d.publicaciones[1].vacante = "nodo-qa";
        });
        expect(problemas).toContain("Publicación nodo-fullstack: empresa:mecasur no puede reaccionar");
        expect(problemas).toContain("Publicación nodo-fullstack: estudiante:kevin no puede reaccionar");
        expect(problemas).toContain("Publicación ximena-estadia: solo enlaza una vacante abierta de la empresa que publica");
    });
});

describe("siembra de demostración · línea de tiempo", () => {
    it("la empresa envía su solicitud al día siguiente de registrarse y la escuela la revisa dos días después", () => {
        const nodo = DATOS_DEMO.empresas.find((e) => e.clave === "nodo-caribe")!;
        expect(lineaEmpresa(nodo)).toMatchObject({ registro: 70, solicitud: 69, revision: 67, aprobacion: 67, suspension: null });
        const pendiente = DATOS_DEMO.empresas.find((e) => e.estadoDemo === "PENDIENTE")!;
        expect(lineaEmpresa(pendiente)).toMatchObject({ revision: null, aprobacion: null });
    });

    it("una vacante que cerró la empresa se cierra después de sus postulaciones y antes de su fecha límite", () => {
        const qa = DATOS_DEMO.vacantes.find((v) => v.clave === "nodo-qa")!;
        const nodo = DATOS_DEMO.empresas.find((e) => e.clave === "nodo-caribe")!;
        const cierre = cierreVacante(qa, nodo, DATOS_DEMO.postulaciones)!;
        expect(cierre).toBeGreaterThan(-qa.cierraEnDias);
        expect(cierre).toBeLessThan(Math.min(...DATOS_DEMO.postulaciones.filter((p) => p.vacante === "nodo-qa").map((p) => p.haceDias)));
    });

    it("el perfil completo pide foto y CV, biografía, una habilidad y experiencia o un proyecto", () => {
        const ximena = DATOS_DEMO.estudiantes.find((e) => e.clave === "ximena")!;
        expect(perfilCompleto(ximena)).toBe(true);
        expect(perfilCompleto({ ...ximena, experiencias: [], proyectos: [] })).toBe(false);
        expect(perfilCompleto({ ...ximena, conFotoYCv: false })).toBe(false);
    });
});
