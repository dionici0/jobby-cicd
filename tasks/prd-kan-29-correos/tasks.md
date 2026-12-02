# Resumen de tareas · KAN-29 · Correos: que salgan al momento, con ZeptoMail y sin código HTML inseguro

Ver el [PRD](prd.md) y la [techspec](techspec.md).

## Tasks

- [x] 1.0 Plantilla escapada con texto plano, código en recuadro y botón solo a Joby (`src/lib/correo/plantilla.ts`)
- [x] 2.0 Envío con ZeptoMail y `sendEmail` sin Resend; aviso al arrancar sin clave
- [x] 3.0 Envío al momento de la cola (`envioAlMomento.ts`) en cada punto que encola, con prueba de guardia
- [x] 4.0 Registro de estudiante y de empresa con la plantilla común; deshacer el registro si el código no sale
- [x] 5.0 Nombre comercial en el correo a los admins y direcciones con `urlDeLaApp()`
- [x] 6.0 Quitar `resend`; `.env.example`, README, `CLAUDE.md` y reglas
- [x] 7.0 Pruebas unitarias y de integración; lint, `tsc` y build
- [x] 8.0 Spec: reglas, decisiones, hallazgos y tickets
- [x] 9.0 Resend de respaldo mientras Zoho no libere el dominio (PM, 2026-11-23): `proveedor.ts`, `resend.ts` por API,
  pruebas y documentos
