import Link from "next/link";
import { ClipboardPen, Link2, UserPlus, Phone, Mail, MapPin, CalendarDays } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { formatDateTime } from "@/lib/labels";
import {
  ONBOARDING_SECTIONS,
  ONBOARDING_STATUS_LABELS,
  ONBOARDING_STATUS_COLORS,
  labelFor,
  formatAnswer,
} from "@/lib/onboarding-form";
import { deleteOnboarding, saveOnboardingNotes } from "@/lib/actions/onboarding";
import { DiagnosticoSection } from "@/components/diagnostico/diagnostico-section";
import { CopyLink } from "./copy-link";
import { StatusButtons } from "./status-buttons";
import { DeleteFichaButton } from "./delete-ficha-button";
import { EtapasDaFicha, type EtapaMarcada } from "./etapas-da-ficha";
import { progresso } from "@/lib/etapas-implantacao";
import { QuadroDeOnboarding, dadosDoOnboarding } from "@/components/onboarding/quadro-onboarding";
import { IniciarOnboarding } from "@/components/onboarding/iniciar";
import type { OnboardingStatus } from "@/generated/prisma/enums";

// Os botões de gerar/regenerar diagnóstico rodam a IA nesta rota.
export const maxDuration = 300;

// "Em aberto" é o padrão: a tela serve pra mostrar quem ainda dá trabalho.
// Ficha concluída sai daqui sozinha quando a campanha entra no ar, e fica
// guardada na própria aba — nada é apagado, só sai da frente.
const EM_ABERTO: OnboardingStatus[] = ["NOVO", "EM_ANDAMENTO"];

const FILTROS: { key: string; label: string }[] = [
  { key: "aberto", label: "Em aberto" },
  { key: "NOVO", label: "Novos" },
  { key: "EM_ANDAMENTO", label: "Em andamento" },
  { key: "CONCLUIDO", label: "Concluídos" },
  { key: "todos", label: "Todos" },
];

export default async function FormulariosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; ver?: string }>;
}) {
  await requireModuleAccess("formularios");
  const { status, ver } = await searchParams;
  const lista = ver === "lista";
  const resumo = await dadosDoOnboarding();
  const abertos = resumo.filter((f) => f.coluna === "NOVO" || f.coluna === "EM_ANDAMENTO");
  const numeros = [
    { rotulo: "Novos", valor: resumo.filter((f) => f.coluna === "NOVO").length, emoji: "🆕", tom: "from-sky-500/15" },
    { rotulo: "Em implantação", valor: resumo.filter((f) => f.coluna === "EM_ANDAMENTO").length, emoji: "🛠️", tom: "from-accent/15" },
    { rotulo: "Atrasados (7 dias)", valor: abertos.filter((f) => f.sit.atrasado).length, emoji: "🚨", tom: "from-red-500/15" },
    { rotulo: "Parados (+2 dias)", valor: abertos.filter((f) => f.sit.semAvanco && f.sit.diasParado >= 2).length, emoji: "⏸️", tom: "from-amber-500/15" },
    { rotulo: "No ar", valor: resumo.filter((f) => f.coluna === "CONCLUIDO").length, emoji: "🚀", tom: "from-emerald-500/15" },
    { rotulo: "Finalizados (30d)", valor: resumo.filter((f) => f.coluna === "FINALIZADO").length, emoji: "✅", tom: "from-zinc-500/15" },
  ];
  const filtro = FILTROS.some((f) => f.key === status) ? status! : "aberto";

  const [fichas, contagem] = await Promise.all([
    prisma.clientOnboarding.findMany({
      where:
        filtro === "todos"
          ? {}
          : filtro === "aberto"
            ? { status: { in: EM_ABERTO } }
            : { status: filtro as OnboardingStatus },
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { id: true, companyName: true } },
        etapas: { orderBy: { concluidoEm: "asc" }, include: { concluidoPor: { select: { name: true } } } },
      },
    }),
    prisma.clientOnboarding.groupBy({ by: ["status"], _count: true }),
  ]);


  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold flex items-center gap-2">
            <ClipboardPen size={20} className="text-accent-texto" /> Onboarding
          </h1>
          <p className="text-sm text-foreground-muted mt-0.5">Lojas novas: do formulário até a campanha no ar (prazo de 7 dias)</p>
        </div>
        <IniciarOnboarding />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
        {numeros.map((n) => (
          <div key={n.rotulo} className={`rounded-2xl border border-border bg-gradient-to-br ${n.tom} to-transparent bg-surface p-3 sm:p-4`}>
            <div className="flex items-center justify-between"><p className="text-2xl font-bold tabular-nums">{n.valor}</p><span className="text-lg">{n.emoji}</span></div>
            <p className="text-xs text-foreground-muted font-medium">{n.rotulo}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href="/formularios" className={`text-sm font-semibold px-4 py-2 rounded-xl border ${!lista ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>Quadro</Link>
        <Link href="/formularios?ver=lista" className={`text-sm font-semibold px-4 py-2 rounded-xl border ${lista ? "bg-accent text-accent-foreground border-accent" : "border-border"}`}>Fichas completas</Link>
        <details className="ml-auto">
          <summary className="cursor-pointer text-sm font-semibold text-accent-texto inline-flex items-center gap-1.5"><Link2 size={14} /> Link do formulário pro cliente</summary>
          <div className="mt-2 rounded-2xl border border-border bg-surface p-4 flex flex-col gap-2 max-w-xl">
            <CopyLink />
            <p className="text-xs text-foreground-muted">O mesmo link pra todo cliente novo — manda no WhatsApp quando fechar. A resposta vira um cartão em “Novos”.</p>
          </div>
        </details>
      </div>

      {!lista ? (
        <QuadroDeOnboarding linkDaFicha={(id) => `/formularios?ver=lista&status=todos#ficha-${id}`} />
      ) : (
      <>
      {/* Filtros por status */}
      <div className="flex flex-wrap gap-2">
        {FILTROS.map((f) => {
          const qtd =
            f.key === "todos"
              ? contagem.reduce((s, c) => s + c._count, 0)
              : f.key === "aberto"
                ? contagem
                    .filter((c) => EM_ABERTO.includes(c.status))
                    .reduce((s, c) => s + c._count, 0)
                : contagem.find((c) => c.status === f.key)?._count ?? 0;
          return (
            <Link
              key={f.key}
              href={f.key === "aberto" ? "/formularios?ver=lista" : `/formularios?ver=lista&status=${f.key}`}
              className={`text-xs font-medium px-3.5 py-2 rounded-lg border transition-colors ${
                filtro === f.key
                  ? "bg-accent text-accent-foreground border-accent"
                  : "border-border text-foreground-muted hover:bg-surface-muted"
              }`}
            >
              {f.label} ({qtd})
            </Link>
          );
        })}
      </div>

      {fichas.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="text-sm text-foreground-muted">
            {filtro === "aberto"
              ? "Nenhuma ficha em aberto — tudo que chegou já está com a campanha no ar. As concluídas ficam na aba \"Concluídos\"."
              : filtro === "todos"
                ? "Nenhuma ficha recebida ainda. Mande o link acima pro cliente novo e a resposta aparece aqui."
                : "Nenhuma ficha nesse status."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {fichas.map((ficha) => {
            const respostas = (ficha.answers ?? {}) as Record<string, string | string[]>;
            // Perguntas que já saíram do formulário continuam aparecendo, pra
            // não perder resposta de ficha antiga.
            const idsConhecidos = new Set(ONBOARDING_SECTIONS.flatMap((s) => s.fields.map((f) => f.id)));
            const extras = Object.keys(respostas).filter((k) => !idsConhecidos.has(k));

            // Data e autor formatados aqui no servidor: a lista de etapas é
            // componente de navegador e não deve depender do fuso de quem abriu.
            const marcadas: EtapaMarcada[] = ficha.etapas.map((e) => ({
              chave: e.chave,
              quando: formatDateTime(e.concluidoEm),
              quem: e.concluidoPor?.name ?? null,
              observacao: e.observacao,
            }));
            const andamento = progresso(marcadas.map((m) => m.chave));

            return (
              <div key={ficha.id} id={`ficha-${ficha.id}`} className="rounded-2xl border border-border bg-surface overflow-hidden scroll-mt-4 target:ring-2 target:ring-accent">
                <div className="p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-semibold">{ficha.companyName}</h2>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            ONBOARDING_STATUS_COLORS[ficha.status]
                          }`}
                        >
                          {ONBOARDING_STATUS_LABELS[ficha.status]}
                        </span>
                        {/* Quanto já andou da implantação, sem precisar abrir. */}
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            andamento.feitas === andamento.total
                              ? "bg-emerald-500/15 text-emerald-500"
                              : "bg-surface-muted text-foreground-muted"
                          }`}
                        >
                          {andamento.feitas}/{andamento.total} etapas
                        </span>
                      </div>
                      <p className="text-sm text-foreground-muted mt-0.5">{ficha.contactName}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-foreground-muted">
                        {ficha.phone && (
                          <a
                            href={`https://wa.me/55${ficha.phone.replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 hover:text-accent-texto"
                          >
                            <Phone size={12} /> {ficha.phone}
                          </a>
                        )}
                        {ficha.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail size={12} /> {ficha.email}
                          </span>
                        )}
                        {ficha.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin size={12} /> {ficha.city}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={12} /> {formatDateTime(ficha.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {ficha.client ? (
                        <Link
                          href={`/clientes/${ficha.client.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border border-border hover:bg-surface-muted"
                        >
                          Ver cliente
                        </Link>
                      ) : (
                        <Link
                          href={`/clientes/novo?ficha=${ficha.id}`}
                          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg bg-accent text-accent-foreground hover:opacity-90"
                        >
                          <UserPlus size={14} /> Cadastrar cliente
                        </Link>
                      )}
                      <DeleteFichaButton
                        action={deleteOnboarding.bind(null, ficha.id)}
                        companyName={ficha.companyName}
                      />
                    </div>
                  </div>

                  <StatusButtons id={ficha.id} status={ficha.status} />

                  <EtapasDaFicha onboardingId={ficha.id} marcadas={marcadas} />

                  <details className="group">
                    <summary className="cursor-pointer text-sm font-medium text-accent-texto hover:underline w-fit">
                      Ver todas as respostas
                    </summary>

                    <div className="mt-4 flex flex-col gap-5">
                      {ONBOARDING_SECTIONS.map((secao) => {
                        const preenchidos = secao.fields.filter((f) => {
                          const v = respostas[f.id];
                          return Array.isArray(v) ? v.length > 0 : !!v;
                        });
                        if (preenchidos.length === 0) return null;
                        return (
                          <div key={secao.title}>
                            <p className="text-xs uppercase tracking-wide text-foreground-muted font-medium mb-2">
                              {secao.title}
                            </p>
                            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                              {preenchidos.map((f) => (
                                <div key={f.id} className={f.type === "textarea" ? "sm:col-span-2" : ""}>
                                  <dt className="text-xs text-foreground-muted">{f.label}</dt>
                                  <dd className="text-sm whitespace-pre-wrap">{formatAnswer(respostas[f.id])}</dd>
                                </div>
                              ))}
                            </dl>
                          </div>
                        );
                      })}

                      {extras.length > 0 && (
                        <div>
                          <p className="text-xs uppercase tracking-wide text-foreground-muted font-medium mb-2">
                            Respostas de perguntas antigas
                          </p>
                          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2.5">
                            {extras.map((k) => (
                              <div key={k}>
                                <dt className="text-xs text-foreground-muted">{labelFor(k)}</dt>
                                <dd className="text-sm whitespace-pre-wrap">{formatAnswer(respostas[k])}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      )}

                      <form action={saveOnboardingNotes.bind(null, ficha.id)} className="flex flex-col gap-2">
                        <label className="text-xs uppercase tracking-wide text-foreground-muted font-medium">
                          Anotações internas
                        </label>
                        <textarea
                          name="internalNotes"
                          rows={2}
                          defaultValue={ficha.internalNotes ?? ""}
                          placeholder="O que já foi feito, o que falta pedir pro cliente..."
                          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent/40"
                        />
                        <button
                          type="submit"
                          className="self-start text-xs font-medium px-3.5 py-2 rounded-lg border border-border hover:bg-surface-muted"
                        >
                          Salvar anotação
                        </button>
                      </form>
                    </div>
                  </details>

                  <DiagnosticoSection onboardingId={ficha.id} meetingNotes={ficha.meetingNotes} />

                  {ficha.internalNotes && (
                    <p className="text-xs text-foreground-muted border-t border-border pt-3">
                      <span className="font-medium">Anotação:</span> {ficha.internalNotes}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </>
      )}
    </div>
  );
}
