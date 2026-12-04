import { HeartHandshake } from "lucide-react";
import { requireModuleAccess } from "@/lib/dal";
import { AbasDoRelacionamento } from "./componentes";

// Legacy Relationship: relacionamento, oportunidades e problemas das lojas — uma área só, com cara própria.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireModuleAccess("relacionamento");
  return (
    <div className="flex flex-col gap-5 max-w-7xl">
      <header className="rounded-3xl bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white p-5 sm:p-6 shadow-lg relative overflow-hidden">
        <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/10 blur-2xl" aria-hidden />
        <div className="relative flex flex-col gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-white/70 font-semibold">Legacy</p>
            <h1 className="text-2xl sm:text-3xl font-bold flex items-center gap-2"><HeartHandshake size={28} /> Relationship</h1>
            <p className="text-sm text-white/80 mt-1">Relacionamento, oportunidades e problemas das lojas — num lugar só.</p>
          </div>
          <AbasDoRelacionamento />
        </div>
      </header>
      {children}
    </div>
  );
}
