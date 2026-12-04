import Link from "next/link";
import { carteiraDoRelacionamento } from "@/lib/relacionamento/dados";
import { Anel } from "../anel";

const FAIXAS = [
  { f: "critica", rotulo: "🔴 Crítica (abaixo de 50)" },
  { f: "atencao", rotulo: "🟠 Atenção (50–69)" },
  { f: "boa", rotulo: "🟢 Boa (70–84)" },
  { f: "otima", rotulo: "💚 Ótima (85+)" },
] as const;

// Legacy Health Score: a nota de cada loja e o porquê dela.
export default async function Saude() {
  const carteira = (await carteiraDoRelacionamento()).sort((a, b) => a.saude.nota - b.saude.nota);
  const media = carteira.length ? Math.round(carteira.reduce((s, c) => s + c.saude.nota, 0) / carteira.length) : 0;
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-3xl border border-border bg-surface p-5 flex flex-col sm:flex-row gap-4 sm:items-center">
        <div className="flex items-center gap-3"><Anel nota={media} faixa={media >= 85 ? "otima" : media >= 70 ? "boa" : media >= 50 ? "atencao" : "critica"} tam={84} /><div><p className="text-xs text-foreground-muted">Saúde média da carteira</p><p className="text-2xl font-bold">{media}/100</p></div></div>
        <div className="text-xs text-foreground-muted sm:ml-auto sm:max-w-md leading-relaxed">
          Começa em 100 e desconta: <b>sem contato</b> há +21 dias (−15) ou +45 (−30), nunca contatada (−25) · <b>satisfação</b> 3/5 (−10), 1–2/5 (−25) · <b>problema</b> aberto (−10 cada, até −20) ou urgente (−25) · <b>sem venda</b> registrada no mês (−10).
        </div>
      </section>
      {FAIXAS.map(({ f, rotulo }) => {
        const lista = carteira.filter((c) => c.saude.faixa === f);
        if (!lista.length) return null;
        return (
          <section key={f} className="flex flex-col gap-2">
            <h3 className="font-bold">{rotulo} <span className="text-foreground-muted font-normal">· {lista.length}</span></h3>
            <div className="grid md:grid-cols-2 gap-2">
              {lista.map((c) => (
                <Link key={c.id} href={`/relacionamento/clientes/${c.id}`} className="rounded-2xl border border-border bg-surface p-3 flex items-center gap-3 hover:shadow-md transition-all">
                  <Anel nota={c.saude.nota} faixa={c.saude.faixa} tam={44} />
                  <div className="min-w-0"><p className="font-semibold truncate">{c.nome}</p><p className="text-xs text-foreground-muted truncate">{c.saude.motivos.join(" · ") || "Tudo em dia"}</p></div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
