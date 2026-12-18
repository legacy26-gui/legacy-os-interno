import { exigirLojista } from "@/lib/loja/sessao";
import { MenuDaLoja } from "./menu";

/** A casca das telas do app da loja: menu lateral (computador) / barra de baixo (celular). */
export async function CascaDaLoja({ children, telaCheia }: { children: React.ReactNode; telaCheia?: boolean }) {
  const l = await exigirLojista();
  return (
    <div className={`casca-loja min-h-dvh bg-zinc-100 dark:bg-zinc-950 lg:pl-60 ${telaCheia ? "" : "pb-20"} lg:pb-0`}>
      <MenuDaLoja loja={l.client.nomeNoApp || l.client.companyName} nome={l.nome} papel={l.ehDono ? "Dono" : "Vendedor"} semBarraNoCelular={telaCheia} />
      {children}
    </div>
  );
}

/** Cabeçalho padrão das telas internas (CRM, Integrador, Simulação). */
export function TopoDaTela({ titulo, sub, acao }: { titulo: string; sub: string; acao?: React.ReactNode }) {
  return (
    <header className="bg-black text-white border-b-2 border-yellow-400">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-5 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-3.5 w-auto lg:hidden" />
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{titulo}</h1>
          <p className="text-sm text-white/50">{sub}</p>
        </div>
        {acao}
      </div>
    </header>
  );
}
