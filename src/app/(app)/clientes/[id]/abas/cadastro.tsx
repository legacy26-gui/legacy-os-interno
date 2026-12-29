import Link from "next/link";
import { ExternalLink, Pencil } from "lucide-react";
import { prisma } from "@/lib/prisma";
import type { PessoaDaCasa } from "@/lib/carteira";
import { canAccessModule } from "@/lib/permissions";
import { deleteClient } from "@/lib/actions/clients";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/labels";
import { DiagnosticoSection } from "@/components/diagnostico/diagnostico-section";
import { DeleteClientButton } from "../../delete-client-button";
import { AttachmentForm } from "../attachment-form";
import { HistoryForm } from "../history-form";

// Aba "Cadastro": o que muda pouco. Contato, contrato, anexos, anotações e a ficha de quando a loja entrou.

const caixa = "rounded-2xl border border-border bg-surface p-5";

export async function AbaCadastro({ id, user }: { id: string; user: PessoaDaCasa & { email?: string | null } }) {
  // Mensalidade é de quem vê o Financeiro. A busca nem traz as receitas pros outros.
  const veValores = canAccessModule(user.role, "financeiro", user.email);
  const [loja, receitas] = await Promise.all([
    prisma.client.findUniqueOrThrow({
      where: { id },
      include: {
        history: { orderBy: { createdAt: "desc" }, take: 50, include: { author: { select: { name: true } } } },
        // Ficha do formulário de entrada: é dela que vem o diagnóstico da IA.
        onboardings: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, meetingNotes: true } },
        attachments: { orderBy: { uploadedAt: "desc" } },
      },
    }),
    veValores ? prisma.revenue.findMany({ where: { clientId: id }, orderBy: { dueDate: "desc" }, take: 5 }) : [],
  ]);
  const ficha = loja.onboardings[0];

  const contato: [string, string][] = [
    ["Responsável", loja.contactName],
    ["Telefone", loja.whatsapp ?? loja.phone ?? "—"],
    ["E-mail", loja.email ?? "—"],
    ["Cidade", [loja.city, loja.state].filter(Boolean).join("/") || "—"],
    ["CNPJ", loja.cnpj ?? "—"],
  ];
  const contrato: [string, string][] = [
    ["Plano", loja.plan ?? "Não definido"],
    ...(veValores
      ? ([["Mensalidade", formatCurrency(loja.monthlyValue.toString())], ["Vencimento", loja.dueDay ? `Dia ${loja.dueDay}` : "—"]] as [string, string][])
      : []),
    ["Cliente desde", formatDate(loja.startDate)],
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid md:grid-cols-2 gap-5 items-start">
        <Dados titulo="Contato" linhas={contato} />
        <Dados titulo="Contrato" linhas={contrato} />
      </div>

      {loja.internalNotes && (
        <section className={caixa}>
          <h2 className="font-semibold">Observações internas</h2>
          <p className="mt-2 text-sm whitespace-pre-wrap">{loja.internalNotes}</p>
        </section>
      )}

      <div className="grid md:grid-cols-2 gap-5 items-start">
        <section className={`${caixa} flex flex-col gap-4`}>
          <h2 className="font-semibold">Anotações</h2>
          <HistoryForm clientId={id} />
          <div className="flex flex-col gap-3 max-h-80 overflow-y-auto">
            {loja.history.length === 0 && <p className="text-sm text-foreground-muted">Nenhuma anotação ainda.</p>}
            {loja.history.map((h) => (
              <div key={h.id} className="border-t border-border pt-3">
                <p className="text-sm">{h.note}</p>
                <p className="text-[13px] text-foreground-muted mt-0.5">{h.author?.name ?? "Sistema"} · {formatDateTime(h.createdAt)}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={`${caixa} flex flex-col gap-4`}>
          <h2 className="font-semibold">Anexos</h2>
          <AttachmentForm clientId={id} />
          <div className="flex flex-col gap-2">
            {loja.attachments.length === 0 && <p className="text-sm text-foreground-muted">Nenhum anexo ainda.</p>}
            {loja.attachments.map((a) => (
              <a key={a.id} href={a.url} target="_blank" rel="noopener noreferrer" className="min-h-11 px-3 rounded-lg border border-border flex items-center justify-between gap-2 text-sm hover:bg-surface-muted">
                <span className="truncate">{a.fileName}</span>
                <ExternalLink size={14} className="text-foreground-muted shrink-0" aria-hidden />
              </a>
            ))}
          </div>
        </section>
      </div>

      {veValores && (
        <section className={caixa}>
          <h2 className="font-semibold">Últimos recebimentos</h2>
          {receitas.length === 0 ? (
            <p className="mt-2 text-sm text-foreground-muted">Nenhum lançamento.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {receitas.map((r) => (
                <li key={r.id} className="py-2.5 flex flex-wrap justify-between gap-x-4 text-sm">
                  <span>{r.description}</span>
                  <span className="text-foreground-muted">{formatDate(r.dueDate)} · <strong className="text-foreground">{formatCurrency(r.value.toString())}</strong></span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {ficha && <DiagnosticoSection onboardingId={ficha.id} meetingNotes={ficha.meetingNotes} />}

      <div className="flex flex-wrap gap-2.5">
        <Link href={`/clientes/${id}/editar`} className="min-h-11 px-5 rounded-xl inline-flex items-center gap-2 font-semibold border border-border bg-surface hover:bg-surface-muted">
          <Pencil size={16} aria-hidden /> Editar cadastro
        </Link>
        <DeleteClientButton action={deleteClient.bind(null, id)} companyName={loja.companyName} />
      </div>
    </div>
  );
}

function Dados({ titulo, linhas }: { titulo: string; linhas: [string, string][] }) {
  return (
    <section className={caixa}>
      <h2 className="font-semibold">{titulo}</h2>
      <dl className="mt-3 flex flex-col gap-2.5 text-sm">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex justify-between gap-4">
            <dt className="text-foreground-muted">{rotulo}</dt>
            <dd className="font-medium text-right break-words min-w-0">{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
