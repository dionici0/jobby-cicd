// RN-EMP-16: límites compartidos por el servidor y los formularios del cambio de correo y de nombre comercial.
// Sin dependencias, para que los componentes de cliente no arrastren Prisma ni el correo.

export const MAX_CARACTERES_MOTIVO_CAMBIO = 500;
export const MAX_CARACTERES_NOMBRE_COMERCIAL = 120;
/** Pasadas 24 horas la escalera de reenvíos vuelve a empezar; a las 48 el cambio sin confirmar ya no sirve. */
export const HORAS_CAMBIO_CORREO_VENCIDO = 48;
