import LandingClient from "./page-components/LandingClient";

// Se arma en cada visita para que el año del pie no se quede en el del despliegue
export const dynamic = "force-dynamic";

export default function LandingPage() {
    return <LandingClient />;
}
