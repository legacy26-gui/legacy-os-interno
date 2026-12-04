import Link from "next/link";
import { Sparkles } from "lucide-react";
import { carteiraDoRelacionamento, numerosDoPainel, prioridades } from "@/lib/relacionamento/dados";
import { TIPOS_DA_AGENDA } from "@/lib/relacionamento/tipos";
import { Cartao, NovoRegistro } from "./componentes";
import { opcoes, registrosNaTela } from "./servidor";

// O painel do Legacy Relationship: os números da carteira, o que a Áquila recomenda e os próximos compromissos.
export default async function PainelDoRelacionamento() {
  const agora = new Date();
  const carteira = await carteiraDoRelacionamento(agora);
  const [n, op, proximos] = await Promise.all([
    numerosDoPainel(carteira, agora),
    opcoes(),
    registrosNaTela({ tipo: { in: [...TIPOS_DA_AGENDA] }, status: "aberto" }, [{ quando: "asc" }], 8),
  ]);
  const prio = prioridades(carteira, 5);
  const faixas = {
    otima: carteira.filter((c) => c.saude.faixa === "otima").length,
    boa: carteira.filter((c) => c.saude.faixa === "boa").length,
    atencao: carteira.filter((c) => c.saude.faixa === "atencao").length,
    critica: carteira.filter((c) => c.saude.faixa === "critica").length,
  };

  const cards: { rotulo: string; valor: number; emoji: string; href: string; tom: string; principal?: boolean }[] = [
    { rotulo: "Clientes na carteira", valor: n.carteira, emoji: "🏪", href: "/relacionamento/clientes", tom: "from-indigo-500/15" },
    { rotulo: "Precisam de atenção", valor: n.atencao, emoji: "⚠️", href: "/relacionamento/clientes?faixa=atencao", tom: "from-red-500/15", principal: true },
    { rotulo: "Sem contato recente", valor: n.semContato, emoji: "🔕", href: "/relacionamento/clientes?faixa=semcontato", tom: "from-amber-500/15", principal: true },
    { rotulo: "Visitas programadas", valor: n.visitas, emoji: "🚗", href: "/relacionamento/agenda", tom: "from-violet-500/15", principal: true },
    { rotulo: "Ligações pendentes", valor: n.ligacoes, emoji: "📞", href: "/relacionamento/agenda", tom: "from-sky-500/15" },
    { rotulo: "Intervenções abertas", valor: n.intervencoes, emoji: "🛠️", href: "/relacionamento/intervencoes", tom: "from-rose-500/15", principal: true },
    { rotulo: "Oportunidades", valor: n.oportunidades, emoji: "💎", href: "/relacionamento/oportunidades", tom: "from-emerald-500/15" },
    { rotulo: "Indicações", valor: n.indicacoes, emoji: "🎯", href: "/relacionamento/indicacoes", tom: "from-fuchsia-500/15" },
    { rotulo: "Onboardings em andamento", valor: n.onboardings, emoji: "🚀", href: "/formularios", tom: "from-teal-500/15" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="hidden sm:flex sm:flex-wrap gap-2">
        <NovoRegistro tipos={["visita", "ligacao", "reuniao", "retorno", "compromisso"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Agendar" grande />
        <NovoRegistro tipos={["intervencao"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Problema" />
        <NovoRegistro tipos={["oportunidade"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Oportunidade" />
        <NovoRegistro tipos={["indicacao"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Indicação" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
        {cards.map((c) => (
          <Link key={c.rotulo} href={c.href} className={`${c.principal ? "" : "hidden sm:block "}rounded-2xl border border-border bg-gradient-to-br ${c.tom} to-transparent bg-surface p-3 sm:p-4 active:scale-95 sm:hover:shadow-md sm:hover:-translate-y-0.5 transition-all`}>
            <div className="flex items-center justify-between sm:block"><p className="text-2xl sm:text-3xl font-bold tabular-nums sm:order-2 sm:mt-1">{c.valor}</p><p className="text-lg sm:text-2xl sm:order-1" aria-hidden>{c.emoji}</p></div>
            <p className="text-[11px] sm:text-xs leading-tight text-foreground-muted font-medium">{c.rotulo}</p>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-4 sm:gap-5 items-start [&>*]:min-w-0">
        <section className="rounded-3xl border border-border bg-surface p-5 flex flex-col gap-3">
          <h2 className="font-bold flex items-center gap-2"><Sparkles size={18} className="text-violet-500" /> Prioridades de hoje</h2>
          {prio.length === 0 ? (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">Carteira saudável — ninguém pedindo atenção urgente. ✨</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {prio.map((p) => (
                <li key={p.id}>
                  <Link href={`/relacionamento/clientes/${p.id}`} className="flex items-center gap-3 rounded-2xl border border-border p-3 hover:bg-surface-muted active:scale-[0.98] transition-all">
                    <span className={`w-10 h-10 rounded-full font-bold text-sm flex items-center justify-center shrink-0 ${p.nota < 50 ? "bg-red-500/15 text-red-500" : "bg-amber-500/15 text-amber-600 dark:text-amber-400"}`}>{p.nota}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold truncate">{p.nome}</span>
                      <span className="block text-xs text-violet-600 dark:text-violet-400 font-medium truncate">{p.acao}</span>
                    </span>
                    <span className="text-foreground-muted shrink-0" aria-hidden>›</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
          {n.atencao > prio.length && <Link href="/relacionamento/clientes?faixa=atencao" className="text-sm font-semibold text-accent text-center py-1">Ver as {n.atencao} lojas que pedem atenção →</Link>}
          <div className="mt-2">
            <p className="text-xs font-semibold text-foreground-muted mb-1.5">Saúde da carteira</p>
            <div className="flex h-3 rounded-full overflow-hidden bg-surface-muted">
              {([["otima", "bg-emerald-500"], ["boa", "bg-lime-500"], ["atencao", "bg-amber-500"], ["critica", "bg-red-500"]] as const).map(([f, cor]) =>
                faixas[f] ? <div key={f} className={cor} style={{ width: `${(faixas[f] / Math.max(1, carteira.length)) * 100}%` }} title={`${faixas[f]} ${f}`} /> : null,
              )}
            </div>
            <p className="text-xs text-foreground-muted mt-1.5">🟢 {faixas.otima} ótima · {faixas.boa} boa · 🟠 {faixas.atencao} atenção · 🔴 {faixas.critica} crítica</p>
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-surface p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">📅 Próximos compromissos</h2>
            <Link href="/relacionamento/agenda" className="text-xs font-semibold text-accent">Agenda →</Link>
          </div>
          {proximos.length === 0 ? <p className="text-sm text-foreground-muted">Nada agendado.</p> : proximos.map((r) => <Cartao key={r.id} r={r} compacto />)}
        </section>
      </div>
    </div>
  );
}
