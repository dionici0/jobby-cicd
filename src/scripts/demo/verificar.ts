import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { faltantesDelExpediente, faltantesParaAprobar } from "@/lib/perfilEmpresa";
import { calcularProgresoEstudiante, faltantesParaPostular } from "@/lib/perfilEstudiante";
import { permisosEmpresa } from "@/lib/empresas/permisosEmpresa";
import { leerImagenGuardada } from "@/lib/imagenes/imagenesEmpresa";
import { leerSnapshotPerfil, leerSnapshotVacante } from "@/lib/postulaciones/snapshot";
import { filtroVacanteVisibleParaEstudiantes } from "@/lib/vacanteEstatus";
import { PUBLICACION_DE_AUTOR_VISIBLE } from "@/actions/comunidad/helpers";
import { describirBase } from "../produccion/revision";
import { CUENTAS } from "./cuentas";
import { CARRERAS_POR_ID } from "./datos/estudiantes";
import { archivoCredenciales, cargarEntorno, leerOpciones, revisarDestino } from "./opciones";
import { DATOS_DEMO, DIAS_MINIMOS_ABIERTA, ESTADOS_PENDIENTES, perfilCompleto } from "./reglas";

// `npm run demo:verificar`: revisa en la base lo que dejó `demo:sembrar`, con las mismas funciones que usa la app
// (aprobar, postular, catálogo, imágenes, comunidad) y que nada vaya a disparar correos. Solo lee.

const RAIZ = path.resolve(__dirname, "..", "..", "..");
const DIA = 86_400_000;

async function main() {
    const opciones = leerOpciones(process.argv.slice(2));
    cargarEntorno(opciones, RAIZ);
    const url = process.env.DATABASE_URL;
    const destino = revisarDestino(opciones, url);
    if (!destino.ok) throw new Error(destino.mensaje);
    console.log(`Base: ${describirBase(url)}`);
    const prisma = new PrismaClient({ datasourceUrl: url });
    const resultados: { ok: boolean; texto: string }[] = [];
    const revisar = (ok: boolean, texto: string) => resultados.push({ ok, texto });
    const ahora = new Date();
    try {
        const carreras = await prisma.carrera.findMany();
        const malas = CARRERAS_POR_ID.filter(([id, nombre]) => carreras.find((c) => c.id === id)?.nombre !== nombre);
        revisar(malas.length === 0, malas.length ? `Carreras con otro id que el del formulario de registro: ${malas.map(([id]) => id).join(", ")}` : "Las 8 carreras tienen el id del formulario de registro");

        const rfcs = DATOS_DEMO.empresas.map((e) => e.rfc);
        const empresas = await prisma.empresa.findMany({ where: { rfc: { in: rfcs } }, include: { usuario: true, constanciaFiscal: true, perfilComunidad: true } });
        revisar(empresas.length === DATOS_DEMO.empresas.length, `${empresas.length} de ${DATOS_DEMO.empresas.length} empresas`);
        for (const d of DATOS_DEMO.empresas) {
            const e = empresas.find((x) => x.rfc === d.rfc);
            if (!e) continue;
            const estatus = d.estadoDemo === "DESACTIVADA" ? "APROBADA" : d.estadoDemo;
            const cuenta = d.estadoDemo === "DESACTIVADA" ? "DESACTIVADA" : "ACTIVA";
            revisar(e.estatus_verificacion === estatus && e.usuario.estadoCuenta === cuenta && Boolean(e.usuario.verifiedAt), `${d.nombre_comercial}: ${estatus}, cuenta ${cuenta}`);
            if (e.primeraAprobacionAt) {
                revisar(faltantesParaAprobar(e, e.constanciaFiscal?.resultado === "VALIDADA").length === 0 && Boolean(e.perfilComunidad), `${d.nombre_comercial}: cumple lo que pide aprobarla y tiene perfil de comunidad`);
            }
            if (d.estadoDemo === "PENDIENTE") {
                revisar(faltantesDelExpediente(e).length === 0 && Boolean(e.constanciaFiscal?.archivoBase64) && e.constanciaFiscal?.resultado === "PENDIENTE",
                    `${d.nombre_comercial}: la escuela puede revisar su constancia y aprobarla en vivo`);
            }
            revisar(permisosEmpresa(e).gestionarVacantes === (e.estatus_verificacion === "APROBADA"), `${d.nombre_comercial}: gestiona vacantes solo si está aprobada`);
            const imagenes = [e.logo_url, e.banner_url, ...e.fotos_empresa].filter((v): v is string => Boolean(v));
            revisar(imagenes.every((v) => leerImagenGuardada(v) !== null), `${d.nombre_comercial}: ${imagenes.length} imágenes que la app puede servir`);
            if (e.suspendidaAt) revisar(ahora.getTime() - e.suspendidaAt.getTime() < 25 * DIA, `${d.nombre_comercial}: la suspensión está lejos de los 30 días que cierran sus vacantes`);
        }

        const matriculas = DATOS_DEMO.estudiantes.map((e) => e.matricula);
        const estudiantes = await prisma.estudiante.findMany({
            where: { matricula: { in: matriculas } }, include: { usuario: true, experiencias: true, experienciasAcreditadas: true, proyectos: true, perfilComunidad: true },
        });
        revisar(estudiantes.length === DATOS_DEMO.estudiantes.length, `${estudiantes.length} de ${DATOS_DEMO.estudiantes.length} estudiantes`);
        for (const d of DATOS_DEMO.estudiantes) {
            const s = estudiantes.find((x) => x.matricula === d.matricula);
            if (!s) continue;
            const completo = perfilCompleto(d);
            const progreso = calcularProgresoEstudiante(s).progreso;
            revisar(completo === (faltantesParaPostular(s).length === 0 && progreso === 100 && Boolean(s.perfil_completado_at)),
                `${d.nombre} ${d.apellidoPaterno}: ${completo ? "perfil al 100% y puede postularse" : `perfil al ${progreso}%, no puede postularse todavía`}`);
            revisar(!s.usuario.aceptaNotificacionesEmpleo && Boolean(s.usuario.verifiedAt), `${d.nombre} ${d.apellidoPaterno}: verificado y sin avisos de empleo por correo`);
            revisar((s.perfilComunidad?.presenciaSocialActiva ?? false) === d.enComunidad, `${d.nombre} ${d.apellidoPaterno}: presencia en comunidad ${d.enComunidad ? "activa" : "apagada"}`);
        }

        const vacantes = await prisma.vacante.findMany({ where: { empresa: { rfc: { in: rfcs } } }, include: { postulaciones: true } });
        revisar(vacantes.length === DATOS_DEMO.vacantes.length, `${vacantes.length} de ${DATOS_DEMO.vacantes.length} vacantes`);
        for (const v of vacantes) {
            if (v.estatus === "ABIERTA" || v.estatus === "PAUSADA") {
                revisar(v.fecha_limite!.getTime() - ahora.getTime() > (DIAS_MINIMOS_ABIERTA - 1) * DIA, `«${v.titulo}»: ${v.estatus.toLowerCase()} y su fecha límite está lejos`);
            }
            if (v.estatus === "CERRADA") revisar(Boolean(v.procesoConcluidoAt && v.causaConclusion), `«${v.titulo}»: cerrada con causa`);
            const pendientes = v.postulaciones.filter((p) => (ESTADOS_PENDIENTES as readonly string[]).includes(p.estatus));
            if (v.estatus === "VENCIDA" || v.estatus === "CERRADA") revisar(pendientes.length === 0, `«${v.titulo}»: sin candidatos esperando respuesta`);
        }
        const enCatalogo = await prisma.vacante.count({ where: { AND: [filtroVacanteVisibleParaEstudiantes(ahora), { empresa: { rfc: { in: rfcs } } }] } });
        const abiertas = DATOS_DEMO.vacantes.filter((v) => v.estadoDemo === "ABIERTA").length;
        revisar(enCatalogo === abiertas, `${enCatalogo} vacantes en el catálogo de estudiantes (se esperaban ${abiertas})`);

        const postulaciones = await prisma.postulacion.findMany({
            where: { estudiante: { matricula: { in: matriculas } } }, include: { eventos: { orderBy: { secuencia: "asc" } } },
        });
        revisar(postulaciones.length === DATOS_DEMO.postulaciones.length, `${postulaciones.length} de ${DATOS_DEMO.postulaciones.length} postulaciones`);
        const historiasBien = postulaciones.filter((p) =>
            p.eventos.length === p.version && p.eventos.every((ev, i) => ev.secuencia === i + 1 && (i === 0 || ev.createdAt >= p.eventos[i - 1].createdAt)) &&
            p.eventos[p.eventos.length - 1]?.estatusNuevo === p.estatus && p.eventos[p.eventos.length - 1].createdAt <= ahora &&
            leerSnapshotPerfil(p.perfil_snapshot) !== null && leerSnapshotVacante(p.vacante_snapshot) !== null && p.cvArchivoId !== null &&
            (p.estatus !== "ACEPTADA" && p.estatus !== "RECHAZADA" || p.resueltaAt !== null) && (p.estatus !== "CANCELADA" || p.canceladaAt !== null));
        revisar(historiasBien.length === postulaciones.length, `${historiasBien.length} postulaciones con su historia, sus snapshots y su CV en orden`);

        const correos = [...DATOS_DEMO.empresas, ...DATOS_DEMO.estudiantes].map((c) => c.correo);
        const usuariosDemo = [...empresas.map((e) => e.usuario), ...estudiantes.map((s) => s.usuario)];
        const enCola = await prisma.outboxEvento.count({ where: { destinatarioEmail: { in: [...correos, ...usuariosDemo.map((u) => u.correo)] }, createdAt: { lt: ahora } } });
        revisar(enCola === 0, `${enCola} correos en la cola para las cuentas sembradas`);

        const publicaciones = await prisma.publicacion.findMany({
            where: { OR: [{ empresa: { rfc: { in: rfcs } } }, { autorPerfil: { estudiante: { matricula: { in: matriculas } } } }] },
            include: { _count: { select: { reacciones: true, comentarios: true } } },
        });
        revisar(publicaciones.length === DATOS_DEMO.publicaciones.length, `${publicaciones.length} de ${DATOS_DEMO.publicaciones.length} publicaciones`);
        revisar(publicaciones.every((p) => p.conteoReacciones === p._count.reacciones && p.conteoComentarios === p._count.comentarios), "Los contadores de reacciones y comentarios cuadran");
        const visibles = await prisma.publicacion.count({ where: { AND: [{ id: { in: publicaciones.map((p) => p.id) } }, PUBLICACION_DE_AUTOR_VISIBLE, { activa: true, ocultaPorModeracion: false }] } });
        revisar(visibles === publicaciones.length, `${visibles} publicaciones se ven en el muro`);
        const reportes = await prisma.reporte.findMany({ where: { estatus: "PENDIENTE", comentario: { publicacionId: { in: publicaciones.map((p) => p.id) } } }, include: { evidencia: true } });
        revisar(reportes.length === 1 && Boolean(reportes[0].evidencia), "1 reporte pendiente con su evidencia, para moderar en vivo");

        const archivo = archivoCredenciales(opciones, destino.base);
        if (fs.existsSync(archivo)) {
            const credenciales = JSON.parse(fs.readFileSync(archivo, "utf8")) as { cuentas: Record<string, { correo: string; password: string }> };
            for (const clave of CUENTAS) {
                const c = credenciales.cuentas[clave];
                const usuario = c && await prisma.user.findUnique({ where: { correo: c.correo } });
                const entra = Boolean(usuario && usuario.estadoCuenta === "ACTIVA" && usuario.verifiedAt && (c.password.startsWith("(") || await bcrypt.compare(c.password, usuario.password_hash)));
                revisar(entra, `Cuenta para exponer «${clave}»: activa y su contraseña funciona`);
            }
        } else {
            revisar(false, `No encontré el archivo de cuentas (${archivo}); no pude probar las contraseñas`);
        }
    } finally {
        await prisma.$disconnect();
    }
    for (const r of resultados) console.log(`${r.ok ? "✅" : "❌"} ${r.texto}`);
    const fallas = resultados.filter((r) => !r.ok).length;
    console.log(fallas ? `\n${fallas} de ${resultados.length} revisiones fallaron.` : `\nTodo bien: ${resultados.length} revisiones.`);
    if (fallas) process.exitCode = 1;
}

main().catch((e) => {
    console.error(`❌ ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
});
