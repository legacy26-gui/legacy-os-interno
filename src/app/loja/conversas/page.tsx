import { exigirLojista } from "@/lib/loja/sessao";
import { CascaDaLoja } from "../casca";
import { ListaDeConversas } from "./lista";
import { BotaoConversaDeTeste } from "./teste";

export const metadata = { title: "Conversas — Legacy One" };

export default async function Conversas({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const l = await exigirLojista();
  const { f, q } = await searchParams;
  return (
    <CascaDaLoja>
      <div className="lg:grid lg:grid-cols-[380px_minmax(0,1fr)] h-[calc(100dvh-5rem)] lg:h-dvh">
        <div className="flex flex-col h-full lg:border-r border-zinc-200 dark:border-zinc-800">
          <header className="bg-[#FFFFFF] dark:bg-[#0C0E11] text-zinc-900 dark:text-[#F5F5F5] px-4 py-5 border-b border-zinc-200 dark:border-[#282C32] flex items-center gap-3"><h1 className="lo-titulo text-lg flex-1">Conversas</h1><BotaoConversaDeTeste /></header>
          <div className="flex-1 min-h-0"><ListaDeConversas l={l} filtro={f} busca={q} /></div>
        </div>
        <div className="hidden lg:flex items-center justify-center bg-[#efeae2] dark:bg-zinc-950 text-zinc-500 text-sm">Escolha uma conversa</div>
      </div>
    </CascaDaLoja>
  );
}
