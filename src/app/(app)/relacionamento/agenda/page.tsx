import { TIPOS_DA_AGENDA } from "@/lib/relacionamento/tipos";
import { Cartao, NovoRegistro, type RegistroNaTela } from "../componentes";
import { opcoes, registrosNaTela } from "../servidor";

// A agenda de relacionamento: visitas, ligações, reuniões, retornos e compromissos — atrasados, hoje, próximos dias e o que já foi feito.
const diaBr = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export default async function Agenda() {
  const agora = new Date();
  const semana = new Date(agora.getTime() - 14 * 86_400_000);
  const [op, abertos, feitos] = await Promise.all([
    opcoes(),
    registrosNaTela({ tipo: { in: [...TIPOS_DA_AGENDA] }, status: { in: ["aberto", "andamento"] } }, [{ quando: "asc" }]),
    registrosNaTela({ tipo: { in: [...TIPOS_DA_AGENDA] }, status: "resolvido", feitoEm: { gte: semana } }, [{ feitoEm: "desc" }], 40),
  ]);
  const hoje = diaBr(agora);
  const amanha = diaBr(new Date(agora.getTime() + 86_400_000));
  const grupos: { titulo: string; tom: string; itens: RegistroNaTela[] }[] = [
    { titulo: "⏰ Atrasados", tom: "text-red-500", itens: abertos.filter((r) => r.quando && diaBr(new Date(r.quando)) < hoje) },
    { titulo: "☀️ Hoje", tom: "text-accent-texto", itens: abertos.filter((r) => r.quando && diaBr(new Date(r.quando)) === hoje) },
    { titulo: "🌙 Amanhã", tom: "", itens: abertos.filter((r) => r.quando && diaBr(new Date(r.quando)) === amanha) },
    { titulo: "🗓️ Próximos dias", tom: "", itens: abertos.filter((r) => r.quando && diaBr(new Date(r.quando)) > amanha) },
    { titulo: "📝 Sem data", tom: "", itens: abertos.filter((r) => !r.quando) },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold">Agenda de relacionamento</h2>
          <p className="text-sm text-foreground-muted">Visitas, ligações, reuniões, retornos e compromissos. O robô lembra no WhatsApp.</p>
        </div>
        <NovoRegistro tipos={["visita", "ligacao", "reuniao", "retorno", "compromisso"]} clientes={op.clientes} pessoas={op.pessoas} rotuloDoBotao="Agendar" grande />
      </div>
      <div className="grid lg:grid-cols-[1.4fr_1fr] gap-5 items-start">
        <div className="flex flex-col gap-4">
          {grupos.filter((g) => g.itens.length).map((g) => (
            <section key={g.titulo} className="rounded-3xl border border-border bg-surface p-4 flex flex-col gap-2.5">
              <h3 className={`font-bold ${g.tom}`}>{g.titulo} <span className="text-xs font-normal text-foreground-muted">({g.itens.length})</span></h3>
              {g.itens.map((r) => <Cartao key={r.id} r={r} />)}
            </section>
          ))}
          {abertos.length === 0 && <p className="rounded-3xl border border-border bg-surface p-8 text-center text-foreground-muted">Nada agendado. Clique em <strong>Agendar</strong> ou mande no WhatsApp: <em>“agendar visita na Vilela sexta 14h”</em>.</p>}
        </div>
        <section className="rounded-3xl border border-border bg-surface p-4 flex flex-col gap-2.5">
          <h3 className="font-bold">✅ Feitos (14 dias)</h3>
          {feitos.length === 0 ? <p className="text-sm text-foreground-muted">Nada ainda.</p> : feitos.map((r) => <Cartao key={r.id} r={r} />)}
        </section>
      </div>
    </div>
  );
}
