import { notFound } from "next/navigation";
import { estaEncendido } from "@/lib/interruptores";
import VincularRelojForm from "./VincularRelojForm";

/** Con el reloj congelado (RN-GEN-01, DEC-058), `/reloj` responde "no encontrado". */
export default function VincularRelojPage() {
    if (!estaEncendido("reloj")) notFound();

    return <VincularRelojForm />;
}
