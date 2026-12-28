import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Video,
  PackageCheck,
  CalendarDays,
} from "lucide-react";
import {
  startOfMonth,
  endOfMonth,
  startOfDay,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  format,
  addMonths,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { empresaAtual } from "@/lib/empresa-atual";
import { CARTEIRA } from "@/lib/carteira";
import { apelidoDoDia } from "@/lib/gravacoes";
import { GravacaoForm, type LojaOpcao } from "./gravacao-form";
import { GravacaoLinha, type GravacaoNaTela } from "./gravacao-linha";

// Calendário das gravações — separado do Calendário geral de propósito.
//
// São dois assuntos diferentes: lá é prazo, contrato, financeiro e férias da
// equipe; aqui é produção de vídeo. Juntos, um escondia o outro.
//
// O quadro mostra duas coisas: no dia da gravação, o que foi gravado; no dia
// do vencimento, o que tem que ser entregue. O prazo da casa é D+1.

export default async function GravacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; dia?: string }>;
}) {
  const user = await requireModuleAccess("gravacoes");
  const empresa = await empresaAtual();
  const { month, dia } = await searchParams;

  // Dia aberto pelo clique no quadro do mês. Formato conferido porque vem da
  // barra de endereço: texto qualquer aqui viraria data inválida na tela.
  const diaAberto = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : null;

  const hoje = new Date();
  const hojeZero = startOfDay(hoje);

  const refDate = month && /^\d{4}-\d{2}$/.test(month) ? new Date(`${month}-01T00:00:00`) : hoje;
  const monthStart = startOfMonth(refDate);
  const monthEnd = endOfMonth(refDate);
  const gridStart = startOfWeek(monthStart);
  const gridEnd = endOfWeek(monthEnd);
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const [gravacoes, pendentes, lojasCadastradas] = await Promise.all([
    // Pela gravação OU pela entrega: gravação do dia 31 entrega no dia 1, e a
    // marca de "entregar" tem que aparecer no mês em que ela cai.
    prisma.gravacao.findMany({
      where: {
        empresa,
        OR: [
          { gravadoEm: { gte: gridStart, lte: gridEnd } },
          { entregaEm: { gte: gridStart, lte: gridEnd } },
        ],
      },
      include: { owner: { select: { name: true } } },
      orderBy: { gravadoEm: "asc" },
    }),
    // O que está devendo entrega, independente do mês aberto na tela.
    //
    // Consulta separada de propósito: a de cima só pega o mês que está sendo
    // olhado, e dívida não respeita mês. Sem isto, virar a página pro mês
    // seguinte escondia a entrega que ninguém fez — que é justamente a que
    // precisa aparecer.
    prisma.gravacao.findMany({
      where: {
        empresa,
        entregueEm: null,
      },
      include: { owner: { select: { name: true } } },
      orderBy: { entregaEm: "asc" },
      take: 60,
    }),
    // A carteira de lojas é da agência. No Treinamentos o nome é digitado.
    empresa === "AGENCIA"
      ? prisma.client.findMany({
          where: CARTEIRA,
          // Cidade junto: a busca da loja procura pelos dois, e duas lojas de
          // nome parecido só se separam assim.
          select: { id: true, companyName: true, city: true, state: true },
          orderBy: { companyName: "asc" },
        })
      : [],
  ]);

  // A loja, no formato que a busca entende.
  const lojas = lojasCadastradas.map((l) => ({
    id: l.id,
    companyName: l.companyName,
    onde: [l.city, l.state].filter(Boolean).join("/") || null,
  }));

  // A lista usa o mês fechado (e não a grade, que pega dias dos meses
  // vizinhos), senão a mesma gravação apareceria em dois meses seguidos.
  const doMes = gravacoes.filter((g) => isSameMonth(g.gravadoEm, monthStart));

  const paraTela = (g: (typeof gravacoes)[number] | (typeof pendentes)[number]): GravacaoNaTela => ({
    id: g.id,
    clientId: g.clientId,
    loja: g.loja,
    quantidade: g.quantidade,
    // Formatado aqui no servidor: é a mesma função que desenha a lista, então
    // o campo do formulário abre com o horário que a pessoa está vendo.
    dataForm: format(g.gravadoEm, "yyyy-MM-dd"),
    horaForm: format(g.gravadoEm, "HH:mm"),
    entregaForm: format(g.entregaEm, "yyyy-MM-dd"),
    horaLabel: format(g.gravadoEm, "HH:mm"),
    dataLabel: format(g.gravadoEm, "EEE dd/MM", { locale: ptBR }),
    entregaLabel: format(g.entregaEm, "dd/MM"),
    entregue: g.entregueEm !== null,
    gravado: g.gravadaOk !== null || g.entregueEm !== null,
    atrasada: g.entregueEm === null && g.entregaEm < hojeZero,
    observacao: g.observacao,
    ownerName: g.owner?.name ?? null,
    // Apagar é de quem lançou, ou do administrador — a ação no servidor
    // confere de novo; isto aqui só evita mostrar botão que não funciona.
    podeApagar: g.ownerId === user.id || user.role === "ADMIN",
  });

  // Agrupado por dia: cada dia vira um quadro próprio lá embaixo.
  const porDia = new Map<string, GravacaoNaTela[]>();
  for (const g of [...doMes].sort((a, b) => b.gravadoEm.getTime() - a.gravadoEm.getTime())) {
    const chave = format(g.gravadoEm, "yyyy-MM-dd");
    const lista = porDia.get(chave) ?? [];
    lista.push(paraTela(g));
    porDia.set(chave, lista);
  }

  // A ordem dos quadros: UMA regra só, do mais recente pro mais antigo.
  //
  // Antes era híbrida — hoje primeiro, depois o futuro, depois o passado — e
  // isso não é uma sequência: a lista pulava pra frente e voltava. Ordem que
  // precisa de explicação não é ordem.
  //
  // No mês corrente o quadro de hoje existe mesmo vazio ("Nada gravado hoje
  // ainda"), porque é a pergunta que a equipe abre a tela pra responder — mas
  // ele fica no lugar dele na sequência, sem furar fila.
  const chaveHoje = format(hoje, "yyyy-MM-dd");
  if (isSameMonth(monthStart, hoje) && !porDia.has(chaveHoje)) porDia.set(chaveHoje, []);

  const quadros = [...porDia.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  // Dia aberto pelo clique no quadro do mês.
  //
  // Sai de `gravacoes` (a faixa inteira que o quadro desenha) e não de
  // `doMes`: o quadro mostra os dias vizinhos do mês anterior e do seguinte, e
  // clicar num deles tem que abrir cheio, não vazio.
  const mesmoDia = (d: Date) => format(d, "yyyy-MM-dd") === diaAberto;

  const gravadoNoDia = diaAberto
    ? gravacoes
        .filter((g) => mesmoDia(g.gravadoEm))
        .sort((a, b) => b.gravadoEm.getTime() - a.gravadoEm.getTime())
        .map(paraTela)
    : [];

  // O que vence pra entregar nesse dia. O dia não é só o que foi gravado nele
  // — o quadro do mês marca as duas coisas, então clicar num dia que só tem
  // entrega não pode abrir em branco.
  //
  // Já entregue fica de fora, e o que foi gravado no próprio dia também: já
  // está na lista de cima, e aparecer duas vezes confunde mais do que ajuda.
  const entregarNoDia = diaAberto
    ? gravacoes
        .filter((g) => !g.entregueEm && mesmoDia(g.entregaEm) && !mesmoDia(g.gravadoEm))
        .sort((a, b) => a.gravadoEm.getTime() - b.gravadoEm.getTime())
        .map(paraTela)
    : [];

  const videosNoMes = doMes.reduce((s, g) => s + g.quantidade, 0);
  const atrasadas = pendentes.filter((g) => g.entregaEm < hojeZero);
  const aEntregarHoje = pendentes.filter((g) => isSameDay(g.entregaEm, hoje));
  const gravarHoje = gravacoes.filter((g) => isSameDay(g.gravadoEm, hoje));
  const pendentesNaTela = pendentes.map(paraTela);

  // Marcas do quadro: o que foi gravado no dia, e o que vence pra entregar.
  // Entrega já feita não entra — o quadro mostra o que ainda se deve, não
  // histórico. O que foi entregue continua na lista, marcado em verde.
  type Marca = { date: Date; label: string; tipo: "gravacao" | "entrega" };
  const marcas: Marca[] = [
    ...gravacoes.map((g) => ({
      date: g.gravadoEm,
      label: `${format(g.gravadoEm, "HH:mm")} ${g.loja} — ${g.quantidade} ${
        g.quantidade === 1 ? "vídeo" : "vídeos"
      }`,
      tipo: "gravacao" as const,
    })),
    ...gravacoes
      .filter((g) => !g.entregueEm)
      .map((g) => ({
        date: g.entregaEm,
        label: `Entregar ${g.loja} — ${g.quantidade} ${g.quantidade === 1 ? "vídeo" : "vídeos"}`,
        tipo: "entrega" as const,
      })),
  ];

  const monthLabelRaw = format(monthStart, "MMMM 'de' yyyy", { locale: ptBR });
  const monthLabel = monthLabelRaw.charAt(0).toUpperCase() + monthLabelRaw.slice(1);
  const prevMonth = format(subMonths(monthStart, 1), "yyyy-MM");
  const nextMonth = format(addMonths(monthStart, 1), "yyyy-MM");
  const weekDays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <Video size={19} className="text-accent-texto" /> Gravações — {monthLabel}
          </h1>
          <p className="text-sm text-foreground-muted mt-0.5">
            O que foi gravado, quantos vídeos e o que vence pra entregar. Gravou hoje, entrega amanhã (D+1).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={`/gravacoes?month=${prevMonth}`}
            className="p-2 rounded-lg border border-border bg-surface hover:bg-surface-muted transition-colors"
            aria-label="Mês anterior"
          >
            <ChevronLeft size={16} />
          </Link>
          <Link
            href="/gravacoes"
            className="px-3 py-2 rounded-lg border border-border bg-surface hover:bg-surface-muted transition-colors text-sm font-medium"
          >
            Hoje
          </Link>
          <Link
            href={`/gravacoes?month=${nextMonth}`}
            className="p-2 rounded-lg border border-border bg-surface hover:bg-surface-muted transition-colors"
            aria-label="Próximo mês"
          >
            <ChevronRight size={16} />
          </Link>
        </div>
      </div>

      {/* ── Resumo: o que importa hoje, em quatro números ─────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Numero rotulo="Atrasadas" valor={atrasadas.length} cor={atrasadas.length ? "text-red-500" : "text-foreground-muted"} destaque={atrasadas.length > 0} />
        <Numero rotulo="Entregar hoje" valor={aEntregarHoje.length} cor="text-cyan-600 dark:text-cyan-400" />
        <Numero rotulo="Gravações hoje" valor={gravarHoje.length} cor="text-accent-texto" />
        <Numero rotulo={`Vídeos em ${format(monthStart, "MMMM", { locale: ptBR })}`} valor={videosNoMes} cor="text-foreground" />
      </div>

      {/* ── Pra entregar: a lista de trabalho ─────────────────────────────
          Tudo que ainda não foi entregue, do mais atrasado pro mais novo. É aqui que se dá a baixa com um toque. */}
      <section className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <PackageCheck size={16} className="text-cyan-500" /> Pra entregar
          </h2>
          <span className="text-xs text-foreground-muted">Gravou hoje → entrega amanhã</span>
        </div>
        {pendentesNaTela.length === 0 ? (
          <p className="px-5 py-6 text-sm text-emerald-500 text-center font-medium">Tudo entregue. ✅</p>
        ) : (
          <div className="flex flex-col divide-y divide-border/60 px-4">
            {pendentesNaTela.map((g) => (
              <GravacaoLinha key={g.id} gravacao={g} lojas={lojas} podeEscolherLoja={empresa === "AGENCIA"} />
            ))}
          </div>
        )}
      </section>

      {/* ── Nova gravação ─────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Video size={16} className="text-accent-texto" /> Nova gravação
          </h2>
        </div>
        <div className="px-5 py-4">
          <GravacaoForm lojas={lojas} podeEscolherLoja={empresa === "AGENCIA"} />
        </div>
      </section>

      <details className="group rounded-2xl border border-border bg-surface overflow-hidden" open>
        <summary className="px-5 py-3.5 cursor-pointer text-sm font-semibold flex items-center justify-between list-none">
          <span className="flex items-center gap-2"><CalendarDays size={16} className="text-foreground-muted" /> Calendário do mês</span>
          <ChevronRight size={16} className="transition-transform group-open:rotate-90 text-foreground-muted" />
        </summary>
      {/* ── Quadro do mês ─────────────────────────────────────────────── */}
      <div className="border-t border-border overflow-hidden">
        <div className="grid grid-cols-7 border-b border-border">
          {weekDays.map((d) => (
            <div
              key={d}
              className="px-2 py-2.5 text-center text-xs font-medium text-foreground-muted uppercase tracking-wide"
            >
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const doDia = marcas.filter((m) => isSameDay(m.date, day));
            const inMonth = isSameMonth(day, monthStart);
            const isToday = isSameDay(day, hoje);
            const chave = format(day, "yyyy-MM-dd");
            const aberto = diaAberto === chave;
            return (
              // O dia inteiro é clicável: abre o quadro só daquele dia lá
              // embaixo. Clicar de novo fecha e volta pra lista toda.
              <Link
                key={day.toISOString()}
                href={
                  aberto
                    ? `/gravacoes?month=${format(monthStart, "yyyy-MM")}`
                    : `/gravacoes?month=${format(monthStart, "yyyy-MM")}&dia=${chave}`
                }
                scroll={false}
                aria-current={aberto ? "date" : undefined}
                title={aberto ? "Fechar este dia" : `Ver só ${format(day, "dd/MM")}`}
                className={`min-h-[100px] border-b border-r border-border p-1.5 flex flex-col gap-1 transition-colors ${
                  inMonth ? "" : "opacity-40"
                } ${aberto ? "bg-accent/10 ring-2 ring-inset ring-accent" : "hover:bg-surface-muted"}`}
              >
                <span
                  className={`text-xs font-medium w-5 h-5 flex items-center justify-center rounded-full ${
                    isToday ? "bg-accent text-accent-foreground" : "text-foreground-muted"
                  }`}
                >
                  {format(day, "d")}
                </span>
                <div className="flex flex-col gap-1">
                  {doDia.slice(0, 3).map((m, i) => (
                    <span
                      key={i}
                      title={m.label}
                      className={`flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded truncate ${
                        m.tipo === "gravacao"
                          ? "bg-accent/15 text-accent-texto"
                          : "bg-cyan-500/15 text-cyan-500"
                      }`}
                    >
                      {m.tipo === "gravacao" ? (
                        <Video size={10} className="shrink-0" />
                      ) : (
                        <PackageCheck size={10} className="shrink-0" />
                      )}
                      <span className="truncate">{m.label}</span>
                    </span>
                  ))}
                  {doDia.length > 3 && (
                    <span className="text-[10px] text-foreground-muted px-1.5">
                      +{doDia.length - 3} mais
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      </details>

      <h2 className="text-sm font-semibold text-foreground-muted uppercase tracking-wide -mb-2">Histórico do mês</h2>

      {/* ── Um quadro por dia ─────────────────────────────────────────────
          Antes era tudo num cartão só, com a data crua no cabeçalho de cada
          bloco — ler "12/11" e descobrir sozinho que é hoje dava trabalho numa
          tela que se consulta às pressas. Agora cada dia tem o quadro dele, e
          o nome do dia vem antes da data. */}
      {diaAberto ? (
        <DiaAberto
          dia={diaAberto}
          chaveHoje={chaveHoje}
          gravado={gravadoNoDia}
          entregar={entregarNoDia}
          voltarPara={`/gravacoes?month=${format(monthStart, "yyyy-MM")}`}
          lojas={lojas}
          podeEscolherLoja={empresa === "AGENCIA"}
        />
      ) : quadros.length === 0 ? (
        <p className="rounded-2xl border border-border bg-surface px-5 py-6 text-sm text-foreground-muted text-center">
          Nenhuma gravação registrada em {monthLabel.toLowerCase()}.
        </p>
      ) : (
        quadros.map(([dia, itens]) => {
          const videosDoDia = itens.reduce((s, g) => s + g.quantidade, 0);
          const data = new Date(`${dia}T12:00`);
          const apelido = apelidoDoDia(dia, chaveHoje);
          const ehHoje = apelido === "Hoje";

          return (
            <div
              key={dia}
              className={`rounded-2xl border bg-surface overflow-hidden ${
                // Hoje ganha a borda do sistema: num empilhado de quadros
                // iguais, achar o de hoje não pode exigir leitura.
                ehHoje ? "border-accent/60" : "border-border"
              }`}
            >
              <div className="px-5 py-3 border-b border-border flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h2 className={`font-semibold ${apelido ? "text-base" : "text-sm"} ${ehHoje ? "text-accent-texto" : ""}`}>
                    {apelido ?? format(data, "EEEE", { locale: ptBR }).replace(/^./, (c) => c.toUpperCase())}
                  </h2>
                  <span className="text-xs text-foreground-muted truncate">
                    {apelido
                      ? format(data, "EEEE, dd/MM", { locale: ptBR })
                      : format(data, "dd/MM", { locale: ptBR })}
                  </span>
                </div>
                {itens.length > 0 && (
                  <p className="text-xs text-foreground-muted shrink-0">
                    {itens.length} {itens.length === 1 ? "gravação" : "gravações"} ·{" "}
                    <strong className="text-accent-texto">{videosDoDia}</strong>{" "}
                    {videosDoDia === 1 ? "vídeo" : "vídeos"}
                  </p>
                )}
              </div>

              {itens.length === 0 ? (
                <p className="px-5 py-5 text-sm text-foreground-muted text-center">
                  Nada gravado hoje ainda.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-border/60 px-5">
                  {itens.map((g) => (
                    <GravacaoLinha
                      key={g.id}
                      gravacao={g}
                      lojas={lojas}
                      podeEscolherLoja={empresa === "AGENCIA"}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

/**
 * O dia aberto pelo clique no quadro do mês.
 *
 * Mostra as duas coisas que acontecem num dia: o que foi gravado nele e o que
 * vence pra entregar nele. São assuntos diferentes — um é produção, o outro é
 * dívida — e o quadro do mês já marca os dois, então abrir o dia tinha que
 * responder os dois.
 */
function DiaAberto({
  dia,
  chaveHoje,
  gravado,
  entregar,
  voltarPara,
  lojas,
  podeEscolherLoja,
}: {
  dia: string;
  chaveHoje: string;
  gravado: GravacaoNaTela[];
  entregar: GravacaoNaTela[];
  voltarPara: string;
  lojas: LojaOpcao[];
  podeEscolherLoja: boolean;
}) {
  const data = new Date(`${dia}T12:00`);
  const apelido = apelidoDoDia(dia, chaveHoje);
  const videos = gravado.reduce((s, g) => s + g.quantidade, 0);

  return (
    <div className="rounded-2xl border border-accent/60 bg-surface overflow-hidden">
      <div className="px-5 py-3 border-b border-border flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="font-semibold text-base text-accent-texto">
            {apelido ?? format(data, "EEEE", { locale: ptBR }).replace(/^./, (c) => c.toUpperCase())}
          </h2>
          <span className="text-xs text-foreground-muted truncate">
            {format(data, "EEEE, dd/MM/yyyy", { locale: ptBR })}
          </span>
        </div>
        {/* Sempre existe caminho de volta: dia aberto não pode virar beco. */}
        <Link
          href={voltarPara}
          scroll={false}
          className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-border bg-surface-muted hover:bg-border/60 transition-colors shrink-0"
        >
          Ver todos os dias
        </Link>
      </div>

      <div className="px-5 py-2.5 border-b border-border flex items-center justify-between gap-3">
        <p className="text-[11px] uppercase tracking-wide text-foreground-muted font-medium flex items-center gap-1.5">
          <Video size={12} className="text-accent-texto" /> Gravado nesse dia
        </p>
        {gravado.length > 0 && (
          <p className="text-xs text-foreground-muted shrink-0">
            {gravado.length} {gravado.length === 1 ? "gravação" : "gravações"} ·{" "}
            <strong className="text-accent-texto">{videos}</strong> {videos === 1 ? "vídeo" : "vídeos"}
          </p>
        )}
      </div>
      {gravado.length === 0 ? (
        <p className="px-5 py-5 text-sm text-foreground-muted text-center">
          Nada foi gravado nesse dia.
        </p>
      ) : (
        <div className="flex flex-col divide-y divide-border/60 px-5">
          {gravado.map((g) => (
            <GravacaoLinha key={g.id} gravacao={g} lojas={lojas} podeEscolherLoja={podeEscolherLoja} />
          ))}
        </div>
      )}

      {/* Só aparece quando há o que entregar: seção vazia é ruído. */}
      {entregar.length > 0 && (
        <>
          <div className="px-5 py-2.5 border-y border-border">
            <p className="text-[11px] uppercase tracking-wide text-foreground-muted font-medium flex items-center gap-1.5">
              <PackageCheck size={12} className="text-cyan-500" /> A entregar nesse dia
            </p>
          </div>
          <div className="flex flex-col divide-y divide-border/60 px-5">
            {entregar.map((g) => (
              <GravacaoLinha key={g.id} gravacao={g} lojas={lojas} podeEscolherLoja={podeEscolherLoja} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Numero({ rotulo, valor, cor, destaque = false }: { rotulo: string; valor: number; cor: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border px-4 py-3 ${destaque ? "border-red-500/50 bg-red-500/5" : "border-border bg-surface"}`}>
      <p className="text-[11px] uppercase tracking-wide text-foreground-muted font-medium">{rotulo}</p>
      <p className={`text-2xl font-semibold mt-0.5 tabular-nums ${cor}`}>{valor}</p>
    </div>
  );
}
