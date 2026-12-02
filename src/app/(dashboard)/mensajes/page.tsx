import { BandejaMensajesPageContent } from "@/components/chat/BandejaMensajesPageContent";
import { notFound } from "next/navigation";
import { estaEncendido, metadatosSiEncendido } from "@/lib/interruptores";

export const generateMetadata = metadatosSiEncendido("chat", {
    title: "Mensajes y Contacto | Joby UTCH",
    description: "Canales de conversación privados con empresas y gestión de solicitudes de contacto.",
});

export const dynamic = "force-dynamic";

export default async function MensajesEstudiantePage({
    searchParams
}: {
    searchParams: Promise<{ c?: string }>;
}) {
    if (!estaEncendido("chat")) notFound();
    const params = await searchParams;
    return <BandejaMensajesPageContent searchParams={params} />;
}
