import { requireModuleAccess } from "@/lib/dal";
import { emTempo } from "@/lib/relacionamento/atendimento";
import { dossiesDasLojas, visitasDaSemana, type Dossie } from "@/lib/relacionamento/dossie";
import { Imprimir } from "./imprimir";

// O documento da visita. Fica fora do menu do sistema e sempre claro: é pra ler, imprimir ou salvar em PDF.

export const metadata = { title: "Documento da visita" };
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const FUSO = "America/Sao_Paulo";
const dataCurta = (d: Date, fuso = FUSO) => d.toLocaleDateString("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", year: "numeric" });
const diasAtras = (d: Date, agora: Date) => {
  const n = Math.max(0, Math.floor((agora.getTime() - d.getTime()) / 86_400_000));
  return n === 0 ? "hoje" : n === 1 ? "ontem" : `há ${n} dias`;
};
const reais = (c: number | null) => (c === null ? "sem dado" : (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: c < 10_000 ? 2 : 0 }));
const umaCasa = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const FAIXA = { otima: "ótima", boa: "boa", atencao: "pede atenção", critica: "crítica" } as const;

export default async function DocumentosPage({ searchParams }: { searchParams: Promise<{ loja?: string; semana?: string }> }) {
  await requireModuleAccess("relacionamento");
  const { loja, semana } = await searchParams;
  const agora = new Date();
  const ids = loja ? [loja] : [...new Set((await visitasDaSemana(semana === "proxima" ? 1 : 0, agora)).visitas.map((v) => v.loja.id))];
  const dossies = await dossiesDasLojas(ids, agora);

  return (
    <div className="min-h-screen print:min-h-0 bg-white text-zinc-900 [color-scheme:light]">
      {/* O fundo do sistema é escuro e vazaria no fim da última página. */}
      <style>{"@media print { html, body { background: #fff !important; height: auto !important; min-height: 0 !important } html { scrollbar-width: none } }"}</style>
      <div className="print:hidden sticky top-0 z-10 bg-white/95 border-b border-zinc-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold">{dossies.length === 1 ? dossies[0].loja.nome : `${dossies.length} documentos`}</p>
        <Imprimir />
      </div>
      {dossies.length === 0 && <p className="p-10 text-center text-zinc-600">Nenhuma loja para mostrar. Marque as visitas da semana primeiro.</p>}
      {dossies.map((d) => <Documento key={d.loja.id} d={d} agora={agora} />)}
    </div>
  );
}

function Documento({ d, agora }: { d: Dossie; agora: Date }) {
  const { loja, vendas, anuncios, atendimento, estoque, ultimaVisita } = d;
  return (
    <article className="max-w-3xl mx-auto px-5 sm:px-10 py-8 print:px-0 print:py-0 break-after-page last:break-after-auto border-b border-zinc-200 print:border-0">
      <header className="border-l-4 border-[#FFD000] pl-4">
        <h1 className="text-2xl font-bold">{loja.nome}</h1>
        <p className="text-sm text-zinc-600">
          {[loja.dono, [loja.cidade, loja.estado].filter(Boolean).join("/"), loja.gestor && `tráfego com ${loja.gestor}`].filter(Boolean).join(" · ")}
        </p>
        <p className="text-sm text-zinc-600">Números de {dataCurta(agora)}</p>
      </header>

      <section className="mt-6 print:mt-4 rounded-xl bg-zinc-100 p-5 print:p-4 break-inside-avoid [print-color-adjust:exact]">
        <h2 className="font-bold">O que conversar</h2>
        <ol className="mt-2 list-decimal pl-5 flex flex-col gap-1.5">{d.pauta.map((p) => <li key={p}>{p}</li>)}</ol>
      </section>

      <Secao titulo="Relacionamento">
        <p className="text-sm">
          Nota da loja: <strong>{loja.saude.nota} de 100, {FAIXA[loja.saude.faixa]}</strong>{loja.saude.motivos.length > 0 && ` (${loja.saude.motivos.join(", ")})`}.
          {d.diasSemVideo !== null && ` Último vídeo gravado há ${d.diasSemVideo} dias.`}
        </p>
        <p className="mt-2 text-sm">
          {ultimaVisita
            ? <>Última visita {diasAtras(ultimaVisita.em, agora)}{ultimaVisita.quem && `, com ${ultimaVisita.quem}`}{ultimaVisita.dados.satisfacao && `, nota ${ultimaVisita.dados.satisfacao} de 5`}. {ultimaVisita.dados.resumo ?? ultimaVisita.descricao}</>
            : "Nenhuma visita registrada até agora."}
        </p>
        {ultimaVisita?.dados.compromissos && <p className="mt-2 text-sm"><strong>Ficou combinado:</strong> {ultimaVisita.dados.compromissos}</p>}
        {d.abertos.length > 0 && (
          <ul className="mt-3 list-disc pl-5 text-sm flex flex-col gap-1">
            {d.abertos.map((a) => <li key={`${a.tipo}${a.titulo}`}><strong>{a.tipo === "intervencao" ? "Problema" : "Oportunidade"} em aberto {diasAtras(a.desde, agora)}:</strong> {a.titulo}</li>)}
          </ul>
        )}
      </Secao>

      <Secao titulo="Vendas">
        <Numeros
          itens={[
            ["Últimos 30 dias", String(vendas.ultimos30)],
            ["Média dos 3 meses antes deste", umaCasa(vendas.media)],
            ["Última venda", vendas.ultima ? diasAtras(vendas.ultima.em, agora) : "sem registro"],
            ["Saem do site por mês", vendas.sairamDoSitePorMes === null ? "sem dado" : umaCasa(vendas.sairamDoSitePorMes)],
          ]}
        />
        <p className="mt-3 text-sm">
          Vendas registradas: {vendas.porMes.map((m) => `${m.quantidade} em ${m.mes}`).join(", ")}.
          {vendas.ultima?.oQue && ` A última foi ${vendas.ultima.oQue}, em ${dataCurta(vendas.ultima.em, "UTC")}.`}
        </p>
        {vendas.sairamDoSitePorMes !== null && vendas.sairamDoSitePorMes >= Math.max(vendas.ultimos30, vendas.media) + 2 && (
          <p className="mt-1 text-sm">Saem mais carros do site do que vendas avisadas. <strong>Pergunte quais foram vendidos.</strong></p>
        )}
      </Secao>

      <Secao titulo="Leads e anúncios">
        <Numeros
          itens={[
            ["Leads em 30 dias", String(d.leads30)],
            ["Leads em 7 dias", anuncios ? String(anuncios.leitura.leads) : "sem dado"],
            ["Gasto em 7 dias", anuncios ? reais(anuncios.leitura.gastoCents) : "sem dado"],
            ["Custo por lead", anuncios ? reais(anuncios.leitura.custoCents) : "sem dado"],
          ]}
        />
        {anuncios && (
          <p className="mt-3 text-sm"><strong>{anuncios.leitura.resumo}</strong> {anuncios.leitura.explicacao}</p>
        )}
      </Secao>

      <Secao titulo="Atendimento da loja">
        {atendimento ? (
          <>
            <Numeros
              itens={[
                ["Tempo para responder", atendimento.medianaMin === null ? "ninguém respondeu" : emTempo(atendimento.medianaMin)],
                ["Conversas em 30 dias", String(atendimento.conversas)],
                ["Esperaram mais de 1h", String(atendimento.maisDeUmaHora)],
                ["Sem resposta de gente", String(atendimento.semResposta)],
              ]}
            />
            <p className="mt-3 text-sm text-zinc-600">Metade dos clientes esperou menos que esse tempo, e metade esperou mais. A resposta da IA não conta.</p>
          </>
        ) : (
          <p className="text-sm">Sem dado. O tempo de resposta só aparece quando o WhatsApp da loja passa pelo Legacy One.</p>
        )}
      </Secao>

      <Secao titulo="Estoque">
        {estoque ? (
          <>
            <Numeros
              itens={[
                ["Carros no site", String(estoque.total)],
                ["Média de dias no site", String(estoque.mediaDeDias)],
                ["Parados há 30 dias ou mais", String(estoque.parados)],
                ["Sem anúncio", estoque.semAnuncio === null ? "sem dado" : String(estoque.semAnuncio)],
              ]}
            />
            <p className="mt-3 text-sm">
              O estoque soma {reais(estoque.valorCents)}.
              {estoque.acimaDaFipe > 0 && ` ${estoque.acimaDaFipe} ${estoque.acimaDaFipe === 1 ? "carro está" : "carros estão"} 10% ou mais acima da FIPE.`}
            </p>
            {estoque.destaques.length > 0 && (
              <table className="mt-4 w-full text-sm">
                <caption className="text-left font-semibold pb-2">Os mais parados</caption>
                <thead>
                  <tr className="text-left text-zinc-600 border-b border-zinc-300">
                    <th className="py-1.5 pr-3 font-medium">Carro</th><th className="py-1.5 pr-3 font-medium text-right">Dias</th><th className="py-1.5 pr-3 font-medium text-right">Preço</th><th className="py-1.5 pr-3 font-medium text-right">FIPE</th><th className="py-1.5 font-medium">Anúncio</th>
                  </tr>
                </thead>
                <tbody>
                  {estoque.destaques.map((c) => (
                    <tr key={c.id} className="border-b border-zinc-200 break-inside-avoid">
                      <td className="py-2 pr-3">{c.titulo}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{c.dias}{c.diasExatos ? "" : "+"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{c.precoCents === null ? "sem preço" : reais(c.precoCents)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{c.fipe ? `${c.fipe.pct > 0 ? "+" : ""}${Math.round(c.fipe.pct * 100)}%` : "—"}</td>
                      <td className="py-2">{{ tem: "Sim", rascunho: "Em preparo", sem: "Não", incerto: "Conferir" }[c.anuncio.tipo]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : (
          <p className="text-sm">Sem dado. O site da loja ainda não está ligado no sistema.</p>
        )}
      </Secao>
    </article>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <section className="mt-7 print:mt-4"><h2 className="text-lg font-bold mb-3 print:mb-2 break-after-avoid">{titulo}</h2>{children}</section>;
}

function Numeros({ itens }: { itens: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-3 break-inside-avoid">
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo} className="rounded-lg border border-zinc-300 px-3 py-2.5 print:py-1.5 flex flex-col-reverse justify-end">
          <dt className="text-xs text-zinc-600">{rotulo}</dt>
          <dd className="text-lg font-bold tabular-nums leading-tight">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
