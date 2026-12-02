import Link from "next/link";
import { ArrowLeft, Building2, GraduationCap, Scale } from "lucide-react";
import { estaEncendido } from "@/lib/interruptores";

export const metadata = {
    title: "Términos y Condiciones del Servicio · Joby UT Chetumal",
    description: "Términos y condiciones para el uso de la Bolsa de Trabajo Joby de la Universidad Tecnológica de Chetumal.",
};

export default function TerminosCondicionesPage() {
    // RN-GEN-01, DEC-090: el texto solo describe las funciones encendidas; con el chat, la comunidad, las acreditaciones
    // o el CV con IA apagados no se mencionan. En Vercel, un cambio de interruptor se ve en el siguiente despliegue.
    // DEC-093: términos generales que describen solo lo que Joby hace hoy; Vinculación los revisa después (DEC-076).
    const chat = estaEncendido("chat");
    const comunidad = estaEncendido("comunidad");
    const acreditaciones = estaEncendido("acreditaciones");
    const cvIa = estaEncendido("cvIa");
    return (
        <div className="min-h-screen bg-slate-50 text-slate-800 antialiased selection:bg-emerald-500 selection:text-white">
            <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200/80">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-emerald-600 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Volver a Joby
                    </Link>
                    <Link
                        href="/aviso-de-privacidad"
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                        Ver Aviso de Privacidad
                    </Link>
                </div>
            </header>

            <section className="bg-gradient-to-b from-white via-slate-50 to-slate-100/60 border-b border-slate-200/60 py-12 sm:py-16">
                <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
                    <div className="inline-flex p-3 rounded-2xl bg-indigo-100/80 text-indigo-700 ring-8 ring-indigo-50 mb-6">
                        <Scale className="w-8 h-8" />
                    </div>
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900">
                        Términos y Condiciones de Uso
                    </h1>
                    <p className="mt-4 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">
                        Reglas y compromisos éticos para estudiantes, egresados y empresas participantes en <span className="font-semibold text-indigo-700">Joby · UT Chetumal</span>.
                    </p>
                    <div className="mt-6 text-xs text-slate-500 font-medium">
                        Última actualización: 30 de noviembre de 2026
                    </div>
                </div>
            </section>

            <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
                <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-xl shadow-slate-200/50 border border-slate-200/80 space-y-10">

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            1. Naturaleza del Servicio y Aceptación
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Joby es una plataforma institucional de vinculación laboral y formativa desarrollada exclusivamente para la comunidad de la <strong>Universidad Tecnológica de Chetumal</strong>. Su propósito es conectar de forma segura a estudiantes y egresados con empresas verificadas para estadías profesionales y empleo formal. La universidad administra la plataforma y el servicio es gratuito para estudiantes y egresados.
                        </p>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Al crear una cuenta aceptas estos términos y el <Link href="/aviso-de-privacidad" className="text-indigo-700 font-semibold hover:underline">Aviso de Privacidad</Link>. Si no estás de acuerdo con ellos, no utilices la plataforma.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            2. Cuentas y Seguridad
                        </h2>
                        <ul className="text-sm sm:text-base text-slate-600 space-y-1.5 list-disc list-inside">
                            <li>Cada persona o empresa usa una sola cuenta. Estudiantes y egresados se registran con su correo institucional (@utchetumal.edu.mx) y su matrícula.</li>
                            <li>Las vacantes de una empresa se muestran una vez que la administración verifica sus datos fiscales.</li>
                            <li>Eres responsable de lo que ocurra con tu cuenta: guarda tu contraseña y no la compartas. Si sospechas que alguien más la usa, cámbiala de inmediato.</li>
                            <li>Puedes suspender tu cuenta de estudiante desde «Configuración»; durante 15 días puedes reactivarla y después se elimina.</li>
                        </ul>
                    </section>

                    <section className="space-y-4">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            3. Obligaciones y Conducta de las Partes
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-5 space-y-2">
                                <div className="flex items-center gap-2 font-bold text-emerald-950 text-sm">
                                    <GraduationCap className="w-4 h-4 text-emerald-600" />
                                    Estudiantes y Egresados
                                </div>
                                <ul className="text-xs sm:text-sm text-slate-600 space-y-1.5 list-disc list-inside">
                                    <li>Proporcionar información veraz y comprobable sobre su matrícula, carrera y experiencia.</li>
                                    <li>Mantener un trato respetuoso y profesional en las postulaciones{chat ? " y chats" : ""} con empresas.</li>
                                    <li>Cumplir con las citas de entrevista y compromisos acordados en estadías aceptadas.</li>
                                    <li>No compartir credenciales de acceso institucional con terceros.</li>
                                </ul>
                            </div>

                            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5 space-y-2">
                                <div className="flex items-center gap-2 font-bold text-indigo-950 text-sm">
                                    <Building2 className="w-4 h-4 text-indigo-600" />
                                    Empresas y Reclutadores
                                </div>
                                <ul className="text-xs sm:text-sm text-slate-600 space-y-1.5 list-disc list-inside">
                                    <li>Publicar únicamente vacantes reales, formales y apegadas a la Ley Federal del Trabajo.</li>
                                    <li><strong>Prohibición absoluta:</strong> Queda terminantemente prohibido cobrar cuotas, exámenes médicos o comisiones a los estudiantes por postularse.</li>
                                    <li>Respetar la confidencialidad de los currículums y datos de contacto de los alumnos, y usarlos solo para el proceso de selección de su vacante.</li>
                                    <li>Mantener actualizados sus datos fiscales y de contacto.</li>
                                    {acreditaciones && <li>Acreditar en tiempo y forma las competencias de estadías concluidas.</li>}
                                </ul>
                            </div>
                        </div>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            4. Moderación, Tolerancia Cero y Sanciones
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            La administración universitaria de Joby mantiene una política de <strong>tolerancia cero</strong> ante acoso, discriminación, estafas, ofertas piramidales o suplantación de identidad. La plataforma cuenta con {comunidad ? "sistemas de denuncia comunitaria y registro de auditoría" : "registro de auditoría"}. La administración puede cerrar vacantes, suspender empresas o desactivar cuentas que incumplan estos términos y, en su caso, dar vista a las autoridades académicas o ministeriales correspondientes.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            5. Notificaciones
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Joby te envía correos y avisos dentro de la plataforma sobre tu cuenta y tus postulaciones: códigos de verificación, cambios de estado y respuestas de las empresas. Son parte del servicio, por lo que se envían mientras tengas una cuenta activa.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            6. Contenido y Propiedad Intelectual
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Lo que publicas (tu perfil, tu CV, las vacantes, el logotipo de tu empresa) sigue siendo tuyo; nos autorizas a mostrarlo dentro de Joby solo para prestar el servicio. Eres responsable de que sea veraz y de tener derecho a publicarlo.{cvIa && " Las sugerencias del CV con inteligencia artificial son orientativas: revisa lo que agregues a tu perfil."} La marca Joby y los elementos institucionales de la UT Chetumal no pueden usarse sin autorización.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            7. Alcance y Responsabilidad
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Joby facilita el contacto entre estudiantes y empresas, pero no es parte de la relación laboral: la contratación, las condiciones y el pago se acuerdan directamente entre ellos. La administración verifica los datos fiscales de cada empresa, pero no garantiza el resultado de un proceso de selección. Si una vacante te parece sospechosa, avísanos desde el <Link href="/centro-de-ayuda" className="text-indigo-700 font-semibold hover:underline">Centro de ayuda</Link>.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-xl font-bold text-slate-900 border-b border-slate-100 pb-2">
                            8. Cambios y Legislación Aplicable
                        </h2>
                        <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            Podemos actualizar estos términos; la versión vigente siempre estará en esta página con su fecha de actualización. Estos términos se rigen por las leyes de los Estados Unidos Mexicanos, y cualquier controversia se atenderá ante las autoridades competentes de Chetumal, Quintana Roo.
                        </p>
                    </section>

                </div>

                <div className="mt-8 text-center">
                    <Link
                        href="/registro"
                        className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-lg shadow-indigo-600/20 transition-all hover:scale-[1.02]"
                    >
                        Volver al Registro de Cuenta
                    </Link>
                </div>
            </main>
        </div>
    );
}
