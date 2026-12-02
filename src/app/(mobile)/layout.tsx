import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
    title: {
        default: "Joby Estudiantes",
        template: "%s · Joby Estudiantes",
    },
    // Sin nombrar funciones que pueden estar apagadas (chat y comunidad, RN-GEN-01)
    description: "La app de Joby para estudiantes de la UT Chetumal.",
    applicationName: "Joby Estudiantes",
    appleWebApp: {
        capable: true,
        statusBarStyle: "default",
        title: "Joby Estudiantes",
    },
    formatDetection: {
        telephone: false,
    },
};

/**
 * Script inline que se ejecuta al cargar cada página de la app móvil.
 * Setea la cookie `joby_native=1` que el middleware usa para identificar
 * requests provenientes del WebView nativo de Capacitor.
 *
 * ¿Por qué es necesario?
 * El WebView de Capacitor NO envía un User-Agent distintivo (usa el UA
 * estándar de Android System WebView) y NO soporta `server.headers` en
 * la config. La única señal universal es la cookie. La inyectamos vía JS
 * para garantizar que esté disponible en requests subsecuentes (fetch,
 * navigation, form submissions).
 *
 * Limitación conocida: la PRIMER request al cargar la página no tiene la
 * cookie. El middleware la acepta basándose solo en el path /m/*. Las
 * requests subsecuentes (incluyendo client-side navigation) sí la llevan.
 *
 * Si en el futuro el primer request también necesita validación, mover la
 * inyección de cookie a `MainActivity.java` usando `evaluateJavascript()`
 * antes de que el WebView haga su primera carga.
 */
const nativeCookieScript = `
(function () {
  try {
    document.cookie = "joby_native=1; path=/; max-age=31536000; SameSite=Lax";
  } catch (e) {
    // Falla silenciosa — el middleware hace fallback al path /m/* para el primer request
  }
})();
`;

export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    viewportFit: "cover",
    themeColor: "#009374",
};

export default function MobileRootLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                dangerouslySetInnerHTML={{ __html: nativeCookieScript }}
            />
            {children}
        </>
    );
}
