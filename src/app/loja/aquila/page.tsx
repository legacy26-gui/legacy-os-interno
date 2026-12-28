import { exigirLojista } from "@/lib/loja/sessao";
import { painelDoFalcao } from "@/lib/loja/falcao";
import { recadosDaAquila } from "@/lib/loja/recado";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { ConversaComAquila } from "../conversa";
import { SUGESTOES_DO_VENDEDOR } from "../sugestoes";

export const metadata = { title: "Áquila — Legacy One" };

// O copiloto em tela inteira. Quem chega com ?p= (a barra do Painel) já entra com a pergunta feita.
export default async function PaginaDaAquila({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const l = await exigirLojista();
  const { p } = await searchParams;
  const recados = recadosDaAquila(await painelDoFalcao(l.clientId), l.ehDono);
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Áquila" sub={l.ehDono ? "Sua copiloto. Ela olha estoque, preços e vendas da loja." : "Sua copiloto de vendas"} />
      <div className="max-w-[1100px] mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        <ConversaComAquila eu={l.id} nome={l.nome} sugestoes={l.ehDono ? undefined : SUGESTOES_DO_VENDEDOR} exemplo={l.ehDono ? undefined : "Ex.: tem SUV até 90 mil?"} pergunta={p?.slice(0, 800)} telaInteira />
        {recados.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">Ela reparou nisto</h2>
            {recados.map((x) => (
              <div key={x.titulo} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
                <p className="font-semibold text-sm">{x.titulo}</p>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">{x.texto}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </CascaDaLoja>
  );
}
