import { prisma } from "@/lib/prisma";
import { agente, ehAgente, EQUIPE } from "@/lib/equipe-ia/gente";
import { abertos, avisosLigados, manual, regras, semTabela } from "@/lib/equipe-ia/guarda";
import { quemFaz } from "@/lib/equipe-ia/mensagens";
import { ensinarEquipe, esquecerRegra, mudarAvisos, salvarManual } from "@/lib/actions/equipe-ia";
import { Decidir, FalarComEquipe } from "./equipe-botoes";

// A equipe de IA dentro do sistema. O dia a dia é pelo WhatsApp; aqui é onde o dono decide com calma, ensina e vê as reuniões.
// Só do dono (a página confere antes de chamar).

const nomeDe = (id: string) => (ehAgente(id) ? agente(id).nome : "Toda a equipe");
const campo = "w-full rounded-xl border border-border bg-background px-4 py-3 text-base";
const botao = "min-h-11 px-5 rounded-xl font-semibold border border-border hover:bg-surface-muted";

async function ler() {
  try {
    const [ligados, propostas, lista, texto, reunioes] = await Promise.all([
      avisosLigados(),
      abertos(),
      regras(),
      manual(),
      prisma.equipeIaReuniao.findMany({ orderBy: { criadaEm: "desc" }, take: 5 }),
    ]);
    return { ligados, propostas, lista, texto, reunioes };
  } catch (e) {
    if (semTabela(e)) return null;
    throw e;
  }
}

export async function Equipe() {
  const d = await ler();
  if (!d) return <p className="rounded-2xl border border-border bg-surface p-5">A equipe de IA está pronta, mas a memória dela só é criada quando esta versão for publicada.</p>;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-border bg-surface p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <h2 className="font-semibold">{d.ligados ? "Eles podem te chamar no WhatsApp" : "Eles só falam quando você chama"}</h2>
          <p className="text-sm text-foreground-muted mt-1">{d.ligados ? "De segunda a sábado, às 8h45: uma reunião curta na segunda e até 2 propostas nos outros dias. Sem nada bom, ficam quietos." : "Ligando, eles escrevem de manhã com ideias e o que decidiram. No WhatsApp você já pode chamar: “Nina, me dá 3 ideias”."}</p>
        </div>
        <form action={mudarAvisos}>
          <input type="hidden" name="ligar" value={d.ligados ? "nao" : "sim"} />
          <button className={d.ligados ? botao : "min-h-11 px-5 rounded-xl font-semibold bg-accent text-accent-foreground hover:brightness-105"}>{d.ligados ? "Desligar" : "Ligar"}</button>
        </form>
      </section>

      <FalarComEquipe equipe={EQUIPE.map(({ id, nome, cargo }) => ({ id, nome, cargo }))} />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Esperando você</h2>
        {d.propostas.length === 0 && <p className="text-sm text-foreground-muted">Nada em aberto.</p>}
        {d.propostas.map((p) => (
          <article key={p.id} className="rounded-2xl border border-border bg-surface p-5">
            <p className="text-sm font-semibold text-foreground-muted">{p.numero}, {nomeDe(p.agente)}</p>
            <h3 className="text-lg font-semibold leading-snug">{p.titulo}</h3>
            <p className="mt-1 text-sm">{p.texto}</p>
            <p className="mt-2 text-sm text-foreground-muted">{quemFaz(p)}</p>
            <Decidir numero={p.numero} />
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-border bg-surface p-5 flex flex-col gap-4">
        <h2 className="text-lg font-semibold">O que você ensinou</h2>
        <ul className="flex flex-col divide-y divide-border">
          {d.lista.map((r) => (
            <li key={r.id} className="py-2 flex items-center justify-between gap-4">
              <span className="min-w-0"><b>{nomeDe(r.para)}:</b> {r.texto}</span>
              <form action={esquecerRegra}><input type="hidden" name="id" value={r.id} /><button className="min-h-11 px-2 text-sm font-semibold text-accent-texto hover:underline" aria-label={`Esquecer: ${r.texto}`}>Esquecer</button></form>
            </li>
          ))}
        </ul>
        <form action={ensinarEquipe} className="flex flex-col sm:flex-row gap-3">
          <select name="para" aria-label="Quem aprende" className={`${campo} sm:w-48`}><option value="todos">Toda a equipe</option>{EQUIPE.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
          <input name="texto" required maxLength={500} aria-label="Regra" placeholder="Ex.: nunca sugerir desconto primeiro" className={campo} />
          <button className={botao}>Ensinar</button>
        </form>
      </section>

      <details className="rounded-2xl border border-border bg-surface p-5">
        <summary className="cursor-pointer font-semibold min-h-11 content-center">Manual que todos leem</summary>
        <form action={salvarManual} className="mt-3 flex flex-col items-start gap-3">
          <textarea key={d.texto} name="texto" defaultValue={d.texto} rows={14} maxLength={12000} aria-label="Manual" className={campo} />
          <button className={botao}>Salvar manual</button>
        </form>
      </details>

      {d.reunioes.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Últimas reuniões</h2>
          {d.reunioes.map((r) => (
            <details key={r.id} className="rounded-2xl border border-border bg-surface p-5">
              <summary className="cursor-pointer font-semibold">{r.tema}</summary>
              <p className="mt-3">{r.resumo}</p>
              {r.discordam && <p className="mt-2 text-sm"><b>Ainda discordam:</b> {r.discordam}</p>}
              <div className="mt-4 flex flex-col gap-3 text-sm">
                {(Array.isArray(r.falas) ? (r.falas as { agente?: string; texto?: string }[]) : []).map((f, i) => <p key={i} className="whitespace-pre-wrap"><b>{nomeDe(String(f?.agente))}:</b> {f?.texto}</p>)}
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
