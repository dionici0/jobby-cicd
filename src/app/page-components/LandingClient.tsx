"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
// Fotos reales de la UT Chetumal, de su sitio oficial (página de instalaciones)
import fotoEdificioUT from "../../../public/landing/ut-chetumal-edificio.jpg";
import fotoFachadaUT from "../../../public/landing/ut-chetumal-fachada.jpg";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LogoJoby } from "@/components/LogoJoby";
import {
    Search,
    ArrowRight,
    ShieldCheck,
    CheckCircle2,
    Sparkles,
    ChevronRight,
    Code2,
    UtensilsCrossed,
    GraduationCap,
    Laptop,
    TrendingUp,
    UserCheck,
    QrCode,
    Clock,
    FileCheck,
    Building,
    Menu,
    X,
    Zap,
    Cpu,
} from "lucide-react";
import { anioEnChetumal } from "@/lib/fechasChetumal";

// DEC-086 (D-07, HZ-82): la portada solo dice lo que Joby hace y no muestra indicadores (PM 2026-11-26). Los conteos
// reales siguen en `src/lib/indicadoresPublicos.ts` (los usa «Acerca de»).

// La búsqueda de vacantes compara palabras del título, la descripción y la empresa (las vacantes no tienen carrera):
// cada carrera busca una palabra corta que suele aparecer en sus vacantes, no su nombre completo
const CARRERAS_POPULARES = [
    { nombre: "Desarrollo y Gestión de Software", busqueda: "Software" },
    { nombre: "Gastronomía", busqueda: "Gastronomía" },
    { nombre: "Mecatrónica", busqueda: "Mecatrónica" },
    { nombre: "Negocios y Mercadotecnia", busqueda: "Mercadotecnia" },
];

const CARRERAS_UT = [
    { nombre: "TSU en Gastronomía", busqueda: "Gastronomía", icon: UtensilsCrossed },
    { nombre: "TSU en Negocios", busqueda: "Mercadotecnia", icon: TrendingUp },
    { nombre: "TSU en Mecatrónica", busqueda: "Mecatrónica", icon: Cpu },
    { nombre: "TSU en TI", busqueda: "Software", icon: Laptop },
    { nombre: "Lic. en Gastronomía", busqueda: "Gastronomía", icon: GraduationCap },
    { nombre: "Lic. en Negocios", busqueda: "Mercadotecnia", icon: Building },
    { nombre: "Ing. en Mecatrónica", busqueda: "Mecatrónica", icon: Zap },
    { nombre: "Ing. de Software", busqueda: "Software", icon: Code2 },
];

export default function LandingClient() {
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [busqueda, setBusqueda] = useState("");
    const router = useRouter();

    const handleBuscar = (e: React.FormEvent) => {
        e.preventDefault();
        const q = busqueda.trim();
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        router.push(`/vacantes${params.toString() ? `?${params.toString()}` : ""}`);
    };

    const handleTagClick = (tag: string) => {
        setBusqueda(tag);
        router.push(`/vacantes?q=${encodeURIComponent(tag)}`);
    };

    return (
        <div className="min-h-screen flex flex-col font-sans text-slate-900 bg-white selection:bg-emerald-100 selection:text-emerald-900">
            {/* 1. NAVBAR */}
            <header className="px-6 py-3.5 border-b border-slate-100 sticky top-0 bg-white/85 backdrop-blur-md z-50 transition-all">
                <div className="container mx-auto flex items-center justify-between">
                    <Link href="/" className="flex items-center gap-2.5 group">
                        {/* La portada lleva el logo de Joby; las demás pantallas conservan «UT» (PM, 2026-11-30) */}
                        <LogoJoby tamano={32} prioridad decorativo />
                        <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-xl tracking-tight text-slate-900">Joby</span>
                            <span className="text-xs text-slate-500 font-medium hidden sm:inline">
                                · UT Chetumal
                            </span>
                        </div>
                    </Link>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-6">
                        <a href="#como-funciona" className="text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors">
                            Cómo funciona
                        </a>
                        <a href="#beneficios" className="text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors">
                            Beneficios
                        </a>
                        <a href="#carreras" className="text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors">
                            Carreras
                        </a>
                        <a href="/centro-de-ayuda" className="text-sm font-medium text-slate-600 hover:text-emerald-600 transition-colors">
                            Ayuda
                        </a>
                    </nav>

                    <div className="hidden md:flex items-center gap-2">
                        <Link href="/login" className="px-4 py-2 text-sm font-semibold text-slate-600 hover:text-emerald-600 transition-colors">
                            Iniciar sesión
                        </Link>
                        <Link
                            href="/registro"
                            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-full transition-all shadow-sm"
                        >
                            Crear cuenta
                        </Link>
                    </div>

                    {/* Mobile menu button */}
                    <button
                        className="md:hidden p-2 text-slate-600 hover:text-slate-900"
                        onClick={() => setIsMenuOpen(!isMenuOpen)}
                        aria-label="Abrir menú"
                    >
                        {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                    </button>
                </div>

                {/* Mobile menu */}
                {isMenuOpen && (
                    <div className="md:hidden mt-4 pb-4 border-t border-slate-100 pt-4 space-y-3">
                        <a href="#como-funciona" className="block text-sm font-medium text-slate-600 hover:text-emerald-600">
                            Cómo funciona
                        </a>
                        <a href="#beneficios" className="block text-sm font-medium text-slate-600 hover:text-emerald-600">
                            Beneficios
                        </a>
                        <a href="#carreras" className="block text-sm font-medium text-slate-600 hover:text-emerald-600">
                            Carreras
                        </a>
                        <a href="/centro-de-ayuda" className="block text-sm font-medium text-slate-600 hover:text-emerald-600">
                            Ayuda
                        </a>
                        <div className="flex flex-col gap-2 pt-2">
                            <Link href="/login" className="px-4 py-2 text-sm font-semibold text-slate-700 text-center">
                                Iniciar sesión
                            </Link>
                            <Link href="/registro" className="px-4 py-2 bg-slate-900 text-white text-sm font-semibold rounded-full text-center">
                                Crear cuenta
                            </Link>
                        </div>
                    </div>
                )}
            </header>

            {/* 2. HERO */}
            <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/40 via-white to-white pt-16 pb-20 lg:pt-24 lg:pb-28">
                {/* Background Blobs */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[120%] h-[800px] -z-10 pointer-events-none">
                    <div className="absolute top-10 left-1/4 w-72 h-72 bg-emerald-200/30 rounded-full blur-3xl animate-pulse" />
                    <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-teal-200/20 rounded-full blur-3xl" />
                </div>

                <div className="container mx-auto px-6 grid lg:grid-cols-2 gap-12 lg:gap-8 items-center">
                    {/* Left Column: Copy */}
                    <div className="space-y-8 max-w-2xl mx-auto lg:mx-0 text-center lg:text-left">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 text-emerald-800 text-xs font-semibold shadow-xs">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            Plataforma oficial de Vinculación UT Chetumal
                        </div>

                        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
                            Tu próxima <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-600">gran oportunidad</span> profesional empieza aquí.
                        </h1>

                        <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mx-auto lg:mx-0">
                            Joby conecta a los estudiantes y egresados de la <strong className="text-slate-800">Universidad Tecnológica de Chetumal</strong> con empresas que la universidad revisa antes de que publiquen vacantes. Te registras con tu correo institucional y sigues cada postulación desde tu panel.
                        </p>

                        {/* Búsqueda principal */}
                        <form onSubmit={handleBuscar} className="relative max-w-xl mx-auto lg:mx-0 bg-white p-2 rounded-2xl shadow-lg shadow-slate-200/50 border border-slate-100 flex items-center gap-2">
                            <div className="flex-1 flex items-center px-3 gap-2">
                                <Search className="w-5 h-5 text-slate-400 shrink-0" />
                                <input
                                    type="text"
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    placeholder="Busca por puesto, empresa o palabra clave"
                                    className="w-full py-3 outline-none text-sm placeholder:text-slate-400 font-medium"
                                />
                            </div>
                            <Button type="submit" className="rounded-xl px-6 py-6 bg-slate-900 hover:bg-emerald-600 text-white font-semibold transition-all">
                                Buscar
                            </Button>
                        </form>

                        {/* Carrera Tags */}
                        <div className="flex flex-wrap gap-2 justify-center lg:justify-start">
                            <span className="text-xs font-semibold text-slate-500 mr-2 self-center">Carreras populares:</span>
                            {CARRERAS_POPULARES.map((carrera) => (
                                <button
                                    key={carrera.nombre}
                                    type="button"
                                    onClick={() => handleTagClick(carrera.busqueda)}
                                    className="px-3 py-1.5 bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 text-slate-700 hover:text-emerald-700 text-xs font-semibold rounded-full transition-all shadow-sm"
                                >
                                    {carrera.nombre}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Right Column: Visual Placeholder */}
                    <div className="relative max-w-lg mx-auto lg:max-w-none lg:ml-auto w-full">
                        <div className="relative rounded-3xl overflow-hidden shadow-2xl shadow-emerald-900/10 border-4 border-white bg-slate-100 aspect-[4/3]">
                            <Image
                                src={fotoEdificioUT}
                                alt="Edificio de la UT Chetumal visto desde arriba, con dos personas caminando hacia la entrada"
                                fill
                                sizes="(max-width: 768px) 100vw, 50vw"
                                className="object-cover"
                                placeholder="blur"
                                priority
                            />
                        </div>

                        {/* Floating badge 1 */}
                        <div className="absolute -bottom-6 -left-6 bg-white p-4 rounded-2xl shadow-xl border border-slate-100 hidden sm:block max-w-[220px] animate-bounce-slow">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                    <ShieldCheck className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-slate-900">Empresas verificadas</p>
                                    <p className="text-[10px] text-slate-500 leading-tight">Revisadas por la UT Chetumal</p>
                                </div>
                            </div>
                        </div>

                        {/* Floating badge 2 */}
                        <div className="absolute -top-4 -right-4 bg-white p-4 rounded-2xl shadow-xl border border-slate-100 hidden sm:block max-w-[200px]">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                                    <Clock className="w-6 h-6" />
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-slate-900">Sigue tu postulación</p>
                                    <p className="text-[10px] text-slate-500 leading-tight">Enviada, vista, en revisión</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 4. BENTO GRID: BENEFICIOS & EXPERIENCIA */}
            <section id="beneficios" className="py-20 bg-white">
                <div className="container mx-auto px-6">

                    <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            Diseñado para el ecosistema universitario
                        </div>
                        <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                            Todo lo que necesitas para tu primera gran oportunidad
                        </h2>
                        <p className="text-slate-600 text-sm sm:text-base">
                            Vacantes, postulaciones y seguimiento en un solo lugar: Joby es la bolsa de trabajo oficial de tu universidad.
                        </p>
                    </div>

                    {/* Bento Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">

                        {/* Bento Card 1 (Wide 2-cols): el perfil del estudiante. Las insignias de empresa no se anuncian: hoy el
                            estudiante no puede pedir la confirmación (HZ-114, DEC-086) */}
                        <div className="md:col-span-2 bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-8 rounded-3xl relative overflow-hidden flex flex-col justify-between shadow-xl">
                            <div className="relative z-10 space-y-4 max-w-md">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                                    <UserCheck className="w-5 h-5" />
                                </div>
                                <h3 className="text-2xl font-bold tracking-tight">
                                    Tu perfil profesional, listo para compartir
                                </h3>
                                <p className="text-slate-300 text-sm leading-relaxed">
                                    Agrega tus experiencias, proyectos y habilidades, arma tu CV en PDF con tus datos y comparte tu perfil con un enlace o un código QR cuando tú quieras.
                                </p>
                            </div>

                            <div className="relative z-10 pt-8 flex flex-wrap gap-2.5">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-emerald-300">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Experiencias y proyectos
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-teal-300">
                                    <Code2 className="w-3.5 h-3.5" />
                                    Habilidades
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-blue-300">
                                    <FileCheck className="w-3.5 h-3.5" />
                                    CV en PDF
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 text-xs font-medium text-purple-300">
                                    <QrCode className="w-3.5 h-3.5" />
                                    Enlace y código QR
                                </span>
                            </div>
                        </div>

                        {/* Bento Card 2 (Tall): lo que el estudiante controla de sus datos (RN-GEN-03, RN-POS-15) */}
                        <div className="bg-emerald-50/50 border border-emerald-100 p-8 rounded-3xl flex flex-col gap-5">
                            <div className="w-10 h-10 rounded-xl bg-white text-emerald-700 flex items-center justify-center shadow-sm">
                                <ShieldCheck className="w-5 h-5" />
                            </div>
                            <h3 className="text-xl font-bold tracking-tight text-slate-900">
                                Tú decides qué se ve
                            </h3>
                            <p className="text-slate-600 text-sm leading-relaxed">
                                Tu perfil público solo se ve si tú lo activas y no muestra tu matrícula; tu CV aparece ahí solo si quieres. Tu teléfono lo ve únicamente la empresa que te selecciona.
                            </p>
                            <Link
                                href="/aviso-de-privacidad"
                                className="mt-auto bg-white p-3 rounded-2xl border border-emerald-100 shadow-sm flex items-center gap-3 hover:border-emerald-300 transition-colors"
                            >
                                <div className="w-8 h-8 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                                    <FileCheck className="w-4 h-4" />
                                </div>
                                <span className="text-xs font-bold text-slate-700">
                                    Lee el aviso de privacidad
                                </span>
                            </Link>
                        </div>

                        {/* Bento Card 3 (Wide): la revisión de empresas (RN-EMP-01, RN-EMP-07) */}
                        <div className="md:col-span-2 bg-slate-50 border border-slate-100 p-8 rounded-3xl flex flex-col md:flex-row items-center gap-8 shadow-sm">
                            <div className="flex-1 space-y-4">
                                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-blue-700 flex items-center justify-center shadow-sm">
                                    <Building className="w-5 h-5" />
                                </div>
                                <h3 className="text-xl font-bold tracking-tight text-slate-900">
                                    Empresas revisadas antes de publicar
                                </h3>
                                <p className="text-slate-600 text-sm leading-relaxed">
                                    La UT revisa los datos de cada empresa antes de que pueda publicar vacantes en Joby.
                                </p>
                                <p className="text-slate-500 text-xs">
                                    Si una empresa deja de cumplir las reglas, la universidad puede suspenderla y sus vacantes dejan de verse.
                                </p>
                            </div>

                            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm w-full sm:w-auto shrink-0 space-y-2 text-xs">
                                <div className="flex items-center gap-2 text-slate-700 font-semibold">
                                    <Clock className="w-4 h-4 text-emerald-600" />
                                    <span>Estatus de tu postulación</span>
                                </div>
                                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 font-medium flex items-center justify-between gap-4">
                                    <span>Desarrollador Junior</span>
                                    <span className="font-bold text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded">En Revisión</span>
                                </div>
                                <div className="p-2 rounded-lg bg-slate-50 text-slate-600 font-medium flex items-center justify-between gap-4">
                                    <span>Auxiliar de Mercadotecnia</span>
                                    <span className="font-bold text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">Enviada</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* 5. CÓMO FUNCIONA (PASO A PASO) */}
            <section id="como-funciona" className="py-20 bg-slate-50/70 border-y border-slate-100">
                <div className="container mx-auto px-6">

                    <div className="text-center max-w-2xl mx-auto mb-16 space-y-3">
                        <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Paso a paso</span>
                        <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                            ¿Cómo iniciar en Joby?
                        </h2>
                        <p className="text-slate-600 text-sm sm:text-base">
                            Comienza en minutos utilizando tus datos como estudiante o egresado.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto relative">

                        {/* Paso 1 */}
                        <div className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs relative flex flex-col items-center text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-emerald-100/70 text-emerald-700 flex items-center justify-center font-bold text-lg mb-2">
                                1
                            </div>
                            <h3 className="font-bold text-slate-900 text-lg">Crea tu cuenta institucional</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Regístrate con tu correo @utchetumal.edu.mx, tu matrícula, tu carrera y tu cuatrimestre (o si ya egresaste), y confirma tu correo con un código.
                            </p>
                        </div>

                        {/* Paso 2 */}
                        <div className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs relative flex flex-col items-center text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-teal-100/70 text-teal-700 flex items-center justify-center font-bold text-lg mb-2">
                                2
                            </div>
                            <h3 className="font-bold text-slate-900 text-lg">Explora y filtra vacantes</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Filtra por tipo de vacante (estadía, medio tiempo o tiempo completo) y por modalidad (presencial, híbrido o remoto).
                            </p>
                        </div>

                        {/* Paso 3 */}
                        <div className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs relative flex flex-col items-center text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-blue-100/70 text-blue-700 flex items-center justify-center font-bold text-lg mb-2">
                                3
                            </div>
                            <h3 className="font-bold text-slate-900 text-lg">Postúlate y sigue tu proceso</h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Envía tu postulación con tu CV y ve en tu panel cuándo la empresa la vio, la está revisando o te respondió.
                            </p>
                        </div>
                    </div>

                    <div className="mt-12 text-center">
                        <Link href="/registro">
                            <Button className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-8 py-5 rounded-full shadow-md shadow-emerald-200 text-base">
                                Registrarme ahora
                                <ArrowRight className="w-4 h-4 ml-2" />
                            </Button>
                        </Link>
                    </div>
                </div>
            </section>

            {/* 6. CARRERAS OFICIALES UT CHETUMAL */}
            <section id="carreras" className="py-20 bg-white">
                <div className="container mx-auto px-6">
                    <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
                        <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Vinculación estratégica</span>
                        <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 tracking-tight">
                            Carreras oficiales UT Chetumal
                        </h2>
                        <p className="text-slate-600 text-sm sm:text-base">
                            Vacantes alineadas con los programas educativos de la universidad.
                        </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-6xl mx-auto">
                        {CARRERAS_UT.map((carrera) => (
                            <button
                                key={carrera.nombre}
                                type="button"
                                onClick={() => handleTagClick(carrera.busqueda)}
                                className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md hover:border-emerald-200 transition-all group flex flex-col items-center text-center"
                            >
                                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:bg-emerald-100 transition-colors">
                                    <carrera.icon className="w-5 h-5" />
                                </div>
                                <span className="text-xs font-bold text-slate-700 leading-tight">{carrera.nombre}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* 7. CTA FINAL */}
            <section className="py-20 bg-emerald-700 text-white relative overflow-hidden">
                {/* La fachada de la UT, tenue bajo el verde: es decorativa */}
                <Image
                    src={fotoFachadaUT}
                    alt=""
                    fill
                    sizes="100vw"
                    className="object-cover object-[center_25%]"
                    placeholder="blur"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-700/90 via-emerald-800/90 to-teal-900/95" />
                <div className="container mx-auto px-6 relative z-10 text-center max-w-3xl">
                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-4">
                        Empieza tu camino profesional en la UT Chetumal
                    </h2>
                    <p className="text-emerald-50/90 mb-8 text-base sm:text-lg">
                        Únete a la bolsa oficial que conecta el talento universitario con el sector productivo de Quintana Roo.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                        <Link href="/registro">
                            <Button className="bg-white hover:bg-emerald-50 text-emerald-700 font-semibold px-8 py-6 rounded-full shadow-lg text-base">
                                Crear cuenta gratis
                                <ChevronRight className="w-5 h-5 ml-1" />
                            </Button>
                        </Link>
                        <Link href="/centro-de-ayuda">
                            <Button variant="outline" className="bg-transparent border-white/30 text-white hover:bg-white/10 hover:text-white font-semibold px-8 py-6 rounded-full text-base">
                                ¿Cómo funciona?
                            </Button>
                        </Link>
                    </div>
                </div>
            </section>

            {/* 8. FOOTER */}
            <footer className="bg-slate-50 border-t border-slate-200 pt-12 pb-8 text-sm text-slate-500">
                <div className="container mx-auto px-6 grid grid-cols-2 sm:grid-cols-4 gap-8">
                    <div className="col-span-2 sm:col-span-1">
                        <div className="flex items-center gap-2 mb-4">
                            <LogoJoby tamano={28} decorativo />
                            <span className="font-bold text-slate-800 text-lg">Joby</span>
                        </div>
                        <p className="leading-relaxed">
                            Plataforma oficial de Vinculación Laboral de la Universidad Tecnológica de Chetumal.
                        </p>
                    </div>

                    <div>
                        <h4 className="font-bold text-slate-800 mb-3">Plataforma</h4>
                        <ul className="space-y-2">
                            <li><a href="#como-funciona" className="hover:text-emerald-600">Cómo funciona</a></li>
                            <li><a href="#beneficios" className="hover:text-emerald-600">Beneficios</a></li>
                            <li><Link href="/vacantes" className="hover:text-emerald-600">Vacantes</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="font-bold text-slate-800 mb-3">Legal</h4>
                        <ul className="space-y-2">
                            <li><Link href="/aviso-de-privacidad" className="hover:text-emerald-600">Aviso de Privacidad</Link></li>
                            <li><Link href="/terminos-y-condiciones" className="hover:text-emerald-600">Términos</Link></li>
                            <li><Link href="/centro-de-ayuda" className="hover:text-emerald-600">Centro de ayuda</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h4 className="font-bold text-slate-800 mb-3">Institución</h4>
                        <ul className="space-y-2">
                            <li className="leading-relaxed">
                                Universidad Tecnológica de Chetumal
                            </li>
                            <li>Acceso Universidad Tecnológica de Chetumal, 77040 Q.R., Mexico</li>
                        </ul>
                    </div>
                </div>
                <div className="container mx-auto px-6 mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <p>© {anioEnChetumal()} Joby · Plataforma oficial UT Chetumal.</p>
                    <p className="text-xs">Hecho con enfoque institucional para la comunidad UTCH.</p>
                </div>
            </footer>
        </div>
    );
}
