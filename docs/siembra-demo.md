# Siembra de demostración (lote 14, DEC-098)

Para la presentación, Joby necesita verse usado: empresas con fotos, vacantes en todos los estados, estudiantes con CV,
postulaciones con su historia y una comunidad con actividad. Tres comandos lo dejan en la base, sin escribirle a nadie.

| Comando | Qué hace |
|---|---|
| `npm run demo:fotos` | Baja las 73 fotos de las empresas (CC0, de StockSnap) a `~/.cache/joby-demo/fotos`. Solo la primera vez |
| `npm run demo:sembrar` | Siembra todo en una sola transacción: si algo falla, la base queda como estaba |
| `npm run demo:verificar` | Revisa lo sembrado con las mismas funciones de la app. Solo lee |

Por omisión los dos últimos usan la base del `.env` y **solo aceptan una base de esta computadora**. Para producción
hace falta `--produccion --confirmar <nombre de la base>`, como `produccion:migrar`.

## Qué siembra

| | Cuántos | Estados |
|---|---|---|
| Empresas | 20 | 13 aprobadas, 2 pendientes (para aprobar en vivo), 1 en correcciones, 1 rechazada, 1 suspendida, 1 desactivada, 1 sin enviar |
| Vacantes | 34 | 24 abiertas, 5 pausadas, 2 vencidas, 3 cerradas (2 por la empresa y 1 al desactivarla) |
| Estudiantes | 20 | 16 con perfil completo, 3 sin terminar, 1 desactivado |
| Postulaciones | 42 | Enviada, vista, en revisión, seleccionada, no seleccionada (también por cierre) y cancelada |
| Comunidad | 15 publicaciones | Comentarios, respuestas, «me gusta» y un reporte pendiente para moderar en vivo |

Cada cosa tiene la historia que dejaría la app: bitácora, historial de comunicación, avisos en la campana (los de hace
más de 3 días ya leídos), snapshots de las postulaciones, CV en PDF, constancia fiscal (marcada como documento de
demostración) y fechas repartidas en los últimos 90 días. También crea la universidad y las 8 carreras si faltan: sin
ellas nadie puede registrarse.

**Nadie recibe correos:**

- Los correos inventados son de dominios `.invalid`, que no existen (RFC 2606).
- No se crea nada en la cola de correos.
- Lo sembrado ya cuenta como avisado en el resumen diario de postulaciones.
- No hay candidatos esperando respuesta en vacantes vencidas o cerradas.
- La suspensión es de hace 10 días, lejos de los 30 que cierran sus vacantes.

Las vacantes abiertas cierran en 20 días o más, así que la tarea diaria no las vence alrededor de la presentación.

## Las cinco cuentas para exponer

| Cuenta | Quién | Para mostrar |
|---|---|---|
| `admin` | Rosa María Ek, de Vinculación | Aprobar las empresas pendientes, moderar el reporte, la bitácora |
| `empresa1` | Nodo Caribe Software | Candidatos en todos los estados, seleccionar, cerrar una vacante |
| `empresa2` | Café Grano del Sur | Otra empresa aprobada, con pocas vacantes: publicar una en vivo |
| `estudiante1` | Ximena Canul | Postulaciones en todos los estados, perfil al 100 % |
| `estudiante2` | Diego Armando Pech | Perfil completo y ninguna postulación: se postula en vivo |

Las contraseñas se generan al azar y quedan en `~/.joby-demo/credenciales-<base>.json` (solo lo lee tu usuario). El
script nunca las muestra. Las demás cuentas tienen una contraseña al azar que nadie conoce.

Para que una cuenta use un correo de verdad (por ejemplo, el admin, que recibe un correo cuando una empresa envía su
solicitud), pásalo con `--cuentas <archivo.json>`:

```json
{
  "admin": { "correo": "vinculacion@ejemplo.mx", "nombre": "Ana", "apellidoPaterno": "Pech" },
  "estudiante2": { "correo": "otro@ejemplo.mx", "password": "una-contraseña-larga" }
}
```

Lo que no venga en el archivo usa el valor de los datos. Si el admin ya existe en la base (una siembra anterior con el
mismo correo), se usa la misma cuenta y su contraseña no cambia.

## Probar en local

```bash
npm run demo:fotos
npm run demo:sembrar
npm run demo:verificar
```

Con otra base: `npm run demo:sembrar -- --env <archivo>`, donde el archivo trae `DATABASE_URL`. El archivo de cuentas
va a otra carpeta con `--credenciales <archivo>`; `demo:verificar` lo usa para probar que cada contraseña entra.

## En producción

1. Que el PM lo apruebe y que las migraciones estén al día (`npm run produccion:revisar`, ver `docs/produccion.md`).
2. Con `.env.produccion` listo:

   ```bash
   npm run demo:sembrar -- --produccion --confirmar <nombre de la base> --cuentas <archivo.json>
   npm run demo:verificar -- --produccion --confirmar <nombre de la base>
   ```

3. Comparte el archivo de credenciales con el equipo por un canal privado, no en el repositorio.

## Volver a sembrar o quitarla

Si ya hay datos de una siembra anterior, `demo:sembrar` se detiene. Con `--reemplazar` borra esas cuentas y lo que
otras cuentas hicieron sobre ellas (comentarios, reportes, bitácora, los correos de la cola que les tocan), y siembra
de nuevo con fechas al día. Con
`--quitar` solo borra. Reconoce lo suyo por los correos `-demo.invalid`, las matrículas y los RFC de los datos.

Se quedan la universidad, las carreras y el admin con correo de verdad. Pasa el mismo `--cuentas` para que se borren
los avisos de su campana.

Los datos viven en `src/scripts/demo/datos/`. Antes de sembrar, `reglas.ts` revisa que cumplan las reglas del spec
(RFC, teléfonos, catálogos, línea de tiempo, quién puede postularse, publicar o reaccionar); `npm test` lo prueba.
