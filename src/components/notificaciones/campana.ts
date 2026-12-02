// Lo que comparten la campana y la página de notificaciones (RN-NOT-08, DEC-068).

/** La página avisa con este evento cuando marca avisos como leídos, para que la campana se actualice al momento. */
export const EVENTO_NOTIFICACIONES_CAMBIARON = "joby:notificaciones-cambiaron";

export function avisarCambioNotificaciones(): void {
    window.dispatchEvent(new Event(EVENTO_NOTIFICACIONES_CAMBIARON));
}

/**
 * Qué cuenta el número de la campana. Suma los avisos sin leer y las postulaciones sin abrir (DEC-068); estas no bajan
 * con «Marcar todas como leídas», sino al abrir cada expediente, y por eso se nombran por separado.
 */
export function explicarCampana(avisos: number, postulaciones: number): string {
    const partes = [
        avisos > 0 ? (avisos === 1 ? "1 aviso sin leer" : `${avisos} avisos sin leer`) : null,
        postulaciones > 0 ? (postulaciones === 1 ? "1 postulación sin abrir" : `${postulaciones} postulaciones sin abrir`) : null,
    ].filter(Boolean);
    return partes.length ? partes.join(" · ") : "Sin pendientes";
}
