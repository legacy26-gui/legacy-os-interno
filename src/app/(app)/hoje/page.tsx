import Link from "next/link";
import { Car, Circle, CircleCheck, Clock, Store, Target, TrendingUp, TriangleAlert, Users, type LucideIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/dal";
import { empresaAtual } from "@/lib/empresa-atual";
import { canAccessModule } from "@/lib/permissions";
import { veTodaACarteira } from "@/lib/carteira";
import { alertasQueAPessoaVe, meusAlertas } from "@/lib/alertas/robo";
import { agruparAlertas, type GrupoDeHoje } from "@/lib/hoje/agrupar";
import { numerosDaCarteira } from "@/lib/hoje/numeros";
import { getFinanceOverview } from "@/lib/metrics";
import { listaDoDia } from "@/lib/tarefas/dados";
import { diaDaCasaComoData } from "@/lib/dia-da-casa";
import { formatCurrency } from "@/lib/labels";
import { reais } from "@/lib/meta/insights";
import { prisma } from "@/lib/prisma";
import { GraficoDeLeads } from "./grafico-de-leads";
import { ListaDePendencias } from "./lista-de-pendencias";

// Hoje: a primeira tela de todo mundo. Responde uma pergunta só: "o que precisa de mim agora?".
//
// Junta o que estava em três lugares que se contradiziam: o Dashboard dizia "49 alertas" enquanto a tela de
// Alertas dizia "tudo em ordem", porque o dono só recebe no celular a mensalidade — o resto é da equipe. Aqui
// dono e gerência veem o da casa inteira, e o gestor vê o dele, pelas mesmas travas de sempre
// (alertas/destinatarios.ts). Quem recebe no CELULAR não mudou.
//
// Não substitui nada por baixo: Meu Dia, Alertas e Números do mês continuam, dentro de "Hoje" no menu.

export const metadata = { title: "Hoje" };

const AVISOS: Record<string, string> = {
  "acesso-negado": "Essa tela não está liberada pro seu nível de acesso.",
  "outra-empresa": "Essa tela é da outra empresa do grupo. Troque a empresa no topo da página pra abrir.",
  "so-grupo": "Gerenciar usuários é de quem tem acesso a todas as empresas do grupo.",
};

/** Relatório que o robô segurou pra direção olhar antes de ir pra loja. */
async function relatoriosParaAprovar(): Promise<GrupoDeHoje | null> {
  const pendentes = await prisma.relatorioParaAprovar.findMany({
    where: { estado: "PENDENTE" },
    select: { id: true, client: { select: { companyName: true } } },
    orderBy: { cplCents: "desc" },
  });
  if (pendentes.length === 0) return null;
  return {
    id: "aprovar",
    titulo: `${pendentes.length} ${pendentes.length === 1 ? "relatório" : "relatórios"} para você aprovar`,
    porque: "Só vão pra loja depois do seu ok",
    nivel: 2,
    itens: pendentes.map((p) => ({ chave: p.id, titulo: p.client.companyName, detalhe: null, link: "/relatorios/aprovar" })),
  };
}

export default async function HojePage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const [user, empresa, { erro }] = await Promise.all([getCurrentUser(), empresaAtual(), searchParams]);
  const aviso = erro ? AVISOS[erro] : undefined;
  const direcaoDaAgencia = empresa === "AGENCIA" && veTodaACarteira(user);
  const veDinheiro = canAccessModule(user.role, "financeiro", user.email);

  const [{ ativos }, aprovar, carteira, financeiro, tarefas] = await Promise.all([
    veTodaACarteira(user) ? alertasQueAPessoaVe() : meusAlertas(),
    direcaoDaAgencia ? relatoriosParaAprovar() : null,
    numerosDaCarteira(user, empresa),
    veDinheiro ? getFinanceOverview(empresa) : null,
    listaDoDia(user.id, diaDaCasaComoData()),
  ]);

  // Só os alertas da empresa aberta: o seletor do topo já diz de qual empresa a pessoa está cuidando.
  const grupos = agruparAlertas(ativos.filter((a) => a.empresa === empresa));
  if (aprovar) grupos.push(aprovar);
  grupos.sort((a, b) => b.nivel - a.nivel);

  const numeros: { icone: LucideIcon; valor: string; rotulo: string }[] = [];
  if (financeiro) {
    numeros.push(
      { icone: TrendingUp, valor: formatCurrency(financeiro.faturamentoMensal), rotulo: "Recebido no mês" },
      { icone: Clock, valor: formatCurrency(financeiro.aReceber), rotulo: "A receber" },
    );
  }
  if (carteira) {
    numeros.push({ icone: Store, valor: String(carteira.lojas), rotulo: veTodaACarteira(user) ? "Lojas na carteira" : "Lojas com você" });
    if (!financeiro) {
      numeros.push(
        { icone: Users, valor: String(carteira.leads7Dias), rotulo: "Leads em 7 dias" },
        { icone: Target, valor: carteira.custoPorLeadCents === null ? "—" : reais(carteira.custoPorLeadCents), rotulo: "Custo por lead" },
      );
    }
    numeros.push({ icone: Car, valor: String(carteira.vendasNoMes), rotulo: "Carros vendidos no mês" });
  }

  const n = grupos.length;
  const titulo = n === 0 ? `Tudo em dia, ${user.name.split(" ")[0]}` : n === 1 ? "1 assunto precisa de você" : `${n} assuntos precisam de você`;
  const abertas = tarefas.filter((t) => !t.feita).length;

  return (
    <div className="flex flex-col gap-6 max-w-[1240px] pb-20 md:pb-0">
      {aviso && (
        <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 flex items-start gap-3 text-sm">
          <TriangleAlert size={17} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" /> {aviso}
        </div>
      )}

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{titulo}</h1>
        {n > 0 && <p className="text-foreground-muted mt-1">Do mais urgente para o menos urgente</p>}
      </div>

      {numeros.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {numeros.map(({ icone: Icone, valor, rotulo }) => (
            <div key={rotulo} className="rounded-2xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <span className="shrink-0 w-11 h-11 rounded-xl bg-accent/20 dark:bg-accent/15 text-accent-texto flex items-center justify-center">
                <Icone size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-lg sm:text-xl font-bold tracking-tight tabular-nums">{valor}</p>
                <p className="text-[13px] leading-tight text-foreground-muted">{rotulo}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-[3fr_2fr] gap-5 items-start [&>*]:min-w-0">
        <ListaDePendencias grupos={grupos} />

        <div className="flex flex-col gap-5">
          {carteira && <GraficoDeLeads dias={carteira.leadsPorDia} />}

          <section className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-semibold">Suas tarefas de hoje</h2>
              {tarefas.length > 0 && <span className="text-sm text-foreground-muted">{abertas === 0 ? "tudo feito" : `${abertas} em aberto`}</span>}
            </div>
            {tarefas.length === 0 ? (
              <p className="mt-3 text-sm text-foreground-muted">Nenhuma tarefa marcada para hoje.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2.5 text-sm">
                {tarefas.map((t) => (
                  <li key={t.id} className="flex items-start gap-3">
                    {t.feita ? <CircleCheck size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> : <Circle size={18} className="shrink-0 text-foreground-muted" />}
                    <span className={t.feita ? "line-through text-foreground-muted" : ""}>
                      {t.titulo}
                      {t.atrasada && !t.feita && <span className="ml-2 text-xs font-semibold text-red-700 dark:text-red-400">atrasada</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {empresa === "AGENCIA" && canAccessModule(user.role, "clientes", user.email) && (
              <Link href="/meu-dia" className="mt-4 inline-block text-sm font-semibold text-accent-texto hover:underline">
                Marcar tarefas e conferir lojas
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
