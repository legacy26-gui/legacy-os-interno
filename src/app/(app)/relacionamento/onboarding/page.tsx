import Link from "next/link";
import { QuadroDeOnboarding } from "@/components/onboarding/quadro-onboarding";
import { IniciarOnboarding } from "@/components/onboarding/iniciar";

export default async function Onboarding() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold">🚀 Onboarding das lojas novas</h2>
          <p className="text-xs text-foreground-muted">Arraste o cartão entre as colunas. Em <b>Finalizado</b> o onboarding recebe baixa.</p>
        </div>
        <div className="flex items-center gap-3"><IniciarOnboarding /><Link href="/formularios" className="text-sm font-semibold text-accent-texto">Aba Onboarding completa →</Link></div>
      </div>
      <QuadroDeOnboarding linkDaFicha={(id) => `/formularios?ver=lista&status=todos#ficha-${id}`} />
    </div>
  );
}
