import { exigirLojista } from "@/lib/loja/sessao";
import { MenuDaLoja } from "./menu";

/** A casca das telas do app da loja: menu lateral (computador) / barra de baixo (celular). */
export async function CascaDaLoja({ children, telaCheia }: { children: React.ReactNode; telaCheia?: boolean }) {
  const l = await exigirLojista();
  return (
    <div className={`casca-loja min-h-dvh bg-zinc-100 dark:bg-zinc-950 lg:pl-60 ${telaCheia ? "" : "pb-20"} lg:pb-0`}>
      <MenuDaLoja eu={l.id} loja={l.client.nomeNoApp || l.client.companyName} nome={l.nome} papel={l.ehDono ? "Dono" : "Vendedor"} semBarraNoCelular={telaCheia} />
      {children}
    </div>
  );
}

/** Cabeçalho padrão das telas internas: título institucional (Montserrat Light espaçado) e subtítulo discreto. */
export function TopoDaTela({ titulo, sub, acao }: { titulo: string; sub: string; acao?: React.ReactNode }) {
  return (
    <header className="bg-zinc-50 dark:bg-[#111419] border-b border-zinc-200 dark:border-zinc-800">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 sm:py-8 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/loja/l1.webp" alt="Legacy One" className="h-7 w-7 lg:hidden" />
        <div className="flex-1 min-w-0">
          <h1 className="lo-titulo text-lg sm:text-2xl truncate">{titulo}</h1>
          <p className="text-[13px] text-zinc-500 mt-1 truncate">{sub}</p>
        </div>
        {acao}
      </div>
    </header>
  );
}
