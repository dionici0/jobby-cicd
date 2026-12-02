// RN-EMP-16: lo que lee la empresa en la pantalla para iniciar sesión después de cambiar su correo, cuando ya se
// cerraron todas sus sesiones. Sin dependencias, para el componente de cliente del login. Textos provisionales
// (fila 13 de «Detalles por definir»).

export const AVISO_LOGIN_CORREO_CAMBIADO = "correo-cambiado";
export const AVISO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE = "correo-cambiado-sin-enlace";

export const TEXTO_LOGIN_CORREO_CAMBIADO =
    "Tu correo cambió. Para entrar, crea tu contraseña con el enlace que enviamos a tu correo nuevo.";
export const TEXTO_LOGIN_CORREO_CAMBIADO_SIN_ENLACE =
    "Tu correo cambió, pero no pudimos enviar el enlace. Usa «¿Olvidaste tu contraseña?» con tu correo nuevo.";
