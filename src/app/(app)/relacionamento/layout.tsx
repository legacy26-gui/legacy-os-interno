import { requireModuleAccess } from "@/lib/dal";
import { AbasDoRelacionamento, BarraDoCelular } from "./componentes";
import { opcoes } from "./servidor";

// Relacionamento, oportunidades e problemas das lojas: a área de quem visita (CS).
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireModuleAccess("relacionamento");
  const op = await opcoes();
  return (
    <div className="flex flex-col gap-4 sm:gap-5 max-w-7xl pb-24 sm:pb-0">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Relacionamento</h1>
          <p className="text-sm text-foreground-muted mt-1">Visitas, oportunidades e problemas das lojas</p>
        </div>
        <AbasDoRelacionamento />
      </header>
      {children}
      <BarraDoCelular clientes={op.clientes} pessoas={op.pessoas} />
    </div>
  );
}
