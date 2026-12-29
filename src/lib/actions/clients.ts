"use server";

import * as z from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess, getCurrentUser } from "@/lib/dal";
import { clienteEDaCarteira } from "@/lib/carteira";
import { canAccessModule } from "@/lib/permissions";
import { PAYMENT_DAYS } from "@/lib/labels";
import { ensureMonthlyMrrRevenues } from "@/lib/mrr-revenue";

const ClientSchema = z.object({
  companyName: z.string().min(2, "Informe o nome da empresa."),
  contactName: z.string().min(2, "Informe o nome do responsável."),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().email("E-mail inválido.").optional().or(z.literal("")),
  city: z.string().optional(),
  state: z.string().optional(),
  cnpj: z.string().optional(),
  startDate: z.string().optional(),
  plan: z.string().optional(),
  monthlyValue: z.coerce.number().min(0, "Valor inválido."),
  dueDay: z.coerce
    .number()
    .int()
    .refine(
      (v) => (PAYMENT_DAYS as readonly number[]).includes(v),
      "Dia de vencimento inválido.",
    )
    .optional(),
  status: z.enum(["ATIVO", "IMPLANTACAO", "PAUSADO", "CANCELADO"]),
  internalNotes: z.string().optional(),
});

export type ClientFormState = { error?: string } | undefined;

function parseClientForm(formData: FormData) {
  return ClientSchema.safeParse({
    companyName: formData.get("companyName"),
    contactName: formData.get("contactName"),
    phone: formData.get("phone") || undefined,
    whatsapp: formData.get("whatsapp") || undefined,
    email: formData.get("email") || undefined,
    city: formData.get("city") || undefined,
    state: formData.get("state") || undefined,
    cnpj: formData.get("cnpj") || undefined,
    startDate: formData.get("startDate") || undefined,
    plan: formData.get("plan") || undefined,
    monthlyValue: formData.get("monthlyValue") || 0,
    dueDay: formData.get("dueDay") || undefined,
    status: formData.get("status"),
    internalNotes: formData.get("internalNotes") || undefined,
  });
}

/**
 * Mensalidade e vencimento só mudam pela mão de quem vê o Financeiro. De qualquer outra pessoa os dois campos são descartados
 * AQUI, venha o que vier do navegador: na loja nova ficam zerados até o dono preencher, na edição continua o que já estava.
 */
function semDinheiro<T extends { monthlyValue: number; dueDay?: number }>(user: { role: Parameters<typeof canAccessModule>[0]; email?: string | null }, data: T): Partial<T> {
  if (canAccessModule(user.role, "financeiro", user.email)) return data;
  const resto: Partial<T> = { ...data };
  delete resto.monthlyValue;
  delete resto.dueDay;
  return resto;
}

export async function createClient(
  _prevState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const user = await requireModuleAccess("clientes");

  const parsed = parseClientForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const data = parsed.data;

  const client = await prisma.client.create({
    data: {
      ...data,
      ...(canAccessModule(user.role, "financeiro", user.email) ? {} : { monthlyValue: 0, dueDay: null }),
      email: data.email || null,
      startDate: data.startDate ? new Date(data.startDate) : null,
    },
  });

  // Cliente criado a partir de uma ficha do formulário de entrada: amarra as
  // duas pontas, pra o diagnóstico da IA aparecer na página do cliente.
  const fichaId = formData.get("fichaId");
  if (typeof fichaId === "string" && fichaId) {
    await prisma.clientOnboarding.update({
      where: { id: fichaId },
      data: { clientId: client.id, status: "CONCLUIDO" },
    });
    await prisma.onboardingAnalysis.updateMany({
      where: { onboardingId: fichaId },
      data: { clientId: client.id },
    });
    revalidatePath("/formularios");
  }

  // Cada cliente adicionado é uma venda — alimenta o painel de números do
  // Comercial automaticamente.
  await prisma.commercialEvent.create({
    // Cliente é da carteira da agência, então a venda dele é da agência.
    data: {
      empresa: "AGENCIA",
      type: "VENDA",
      companyName: client.companyName,
      value: client.monthlyValue,
    },
  });

  // Cliente ativo com mensalidade já entra automaticamente no Financeiro,
  // lançado no dia de pagamento escolhido — sem precisar esperar o mês virar.
  if (client.status === "ATIVO" && Number(client.monthlyValue) > 0) {
    await ensureMonthlyMrrRevenues();
  }

  revalidatePath("/clientes");
  revalidatePath("/financeiro", "layout");
  revalidatePath("/comercial");
  redirect(`/clientes/${client.id}`);
}

export async function updateClient(
  clientId: string,
  _prevState: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const user = await requireModuleAccess("clientes");
  // A lista e a tela de edição já são recortadas pela carteira, mas o id vem
  // do navegador: é aqui que "cada um só mexe no seu" existe de verdade.
  if (!(await clienteEDaCarteira(user, clientId))) {
    return { error: "Este cliente não está na sua carteira." };
  }

  const parsed = parseClientForm(formData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }
  const data = parsed.data;

  const previous = await prisma.client.findUnique({
    where: { id: clientId },
    select: { status: true, monthlyValue: true },
  });

  const client = await prisma.client.update({
    where: { id: clientId },
    data: {
      ...semDinheiro(user, data),
      email: data.email || null,
      startDate: data.startDate ? new Date(data.startDate) : null,
    },
  });

  // Virou Cancelado agora — é um churn, alimenta o painel de números do
  // Comercial automaticamente.
  if (previous?.status !== "CANCELADO" && client.status === "CANCELADO") {
    await prisma.commercialEvent.create({
      data: {
        empresa: "AGENCIA",
        type: "CHURN",
        companyName: client.companyName,
        value: client.monthlyValue,
      },
    });
    revalidatePath("/comercial");
  }

  // Saiu de Ativo (cancelado, pausado, etc.) — some do Financeiro dos meses
  // SEGUINTES: apaga as cobranças futuras que ainda não foram pagas, pra não
  // ficar cobrança fantasma de cliente que não é mais ativo.
  //
  // ── Por que o mês corrente fica, e antes não ficava ─────────────────────
  //
  // Isto apagava "deste mês em diante", e a conta do mês corrente é dinheiro
  // que a agência tem a receber: o serviço do mês foi entregue, e o cliente
  // que sai no dia 14 costuma pagar a mensalidade de novembro assim mesmo —
  // muitas vezes no dia seguinte.
  //
  // Apagar a cobrança do mês em que o cliente saiu fazia três coisas erradas
  // de uma vez: sumia com a receita do mês no Financeiro, baixava o
  // faturamento do mês fechado, e tirava da frente a cobrança que alguém
  // ainda precisa receber. Reaparecer não reaparece: `ensureMonthlyMrrRevenues`
  // só gera pra quem está na carteira, e ele acabou de sair dela.
  //
  // Então o corte passou pro PRIMEIRO DIA DO MÊS SEGUINTE. Se a saída for de
  // um cliente que não deve o mês corrente, apagar UMA linha na mão no
  // Financeiro é um clique — recuperar uma cobrança apagada sozinha não é.
  if (previous?.status === "ATIVO" && client.status !== "ATIVO") {
    const agora = new Date();
    const mesQueVem = new Date(
      Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth() + 1, 1),
    );
    await prisma.revenue.deleteMany({
      where: {
        empresa: "AGENCIA",
        clientId,
        status: { in: ["PENDENTE", "ATRASADO"] },
        dueDate: { gte: mesQueVem },
      },
    });
  }

  // Mensalidade mudou com o cliente continuando Ativo — atualiza a cobrança
  // deste mês (se ainda não foi paga) pro valor novo, senão ela fica com o
  // preço velho pra sempre e o MRR do topo não bate mais com o quadro/lista
  // de receitas (que somam o que já foi lançado, no preço antigo).
  if (
    previous?.status === "ATIVO" &&
    client.status === "ATIVO" &&
    Number(previous.monthlyValue) !== Number(client.monthlyValue)
  ) {
    const monthStart = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1),
    );
    const monthEnd = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1),
    );
    await prisma.revenue.updateMany({
      where: {
        empresa: "AGENCIA",
        clientId,
        status: { in: ["PENDENTE", "ATRASADO"] },
        dueDate: { gte: monthStart, lt: monthEnd },
        description: { startsWith: "[MRR]" },
      },
      data: { value: client.monthlyValue },
    });
  }

  if (client.status === "ATIVO" && Number(client.monthlyValue) > 0) {
    await ensureMonthlyMrrRevenues();
  }

  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clientId}`);
  revalidatePath("/financeiro", "layout");
  redirect(`/clientes/${clientId}`);
}

export type ExclusaoDeCliente = {
  erro?: string;
  /** O tamanho do estrago, pra ser lido ANTES do segundo clique. */
  precisaConfirmar?: string;
};

/**
 * Apaga um cliente — e, com ele, tudo que é dele.
 *
 * ── O defeito que isto conserta ──────────────────────────────────────────
 *
 * Clicar em excluir numa loja com conta de anúncio dava tela de erro. O
 * banco recusa apagar um cliente enquanto houver MetaAdAccount apontando pra
 * ele, e a recusa subia como falha de servidor — sem explicação nenhuma pra
 * quem clicou.
 *
 * ── Por que agora ele avisa antes ────────────────────────────────────────
 *
 * Porque "excluir cliente" apaga MUITO mais do que a ficha. Vão junto as
 * vendas registradas, as receitas, os contratos e todo o histórico de
 * anúncios. Isso muda número de mês fechado: o Controle de Vendas e o
 * Financeiro passam a mostrar um passado diferente do que mostravam ontem, e
 * não há desfazer.
 *
 * Quem clica em "excluir" raramente quer isso. Quase sempre quer "este
 * cliente saiu" — que é o status Cancelado, e esse preserva o histórico. Por
 * isso a confirmação conta o que vai sumir e diz qual é a alternativa.
 */
export async function deleteClient(
  clientId: string,
  confirmado = false,
): Promise<ExclusaoDeCliente> {
  const user = await requireModuleAccess("clientes");
  // Apagar cliente de outro gestor seria o pior caso: some pra todo mundo.
  if (!(await clienteEDaCarteira(user, clientId))) {
    return { erro: "Este cliente não está na sua carteira." };
  }

  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: {
      companyName: true,
      monthlyValue: true,
      status: true,
      metaAdAccounts: { select: { id: true } },
    },
  });
  if (!client) return { erro: "Cliente não encontrado." };

  const contas = client.metaAdAccounts.map((c) => c.id);

  const [vendas, receitas, contratos, dias] = await Promise.all([
    prisma.clientSale.count({ where: { clientId } }),
    prisma.revenue.count({ where: { clientId } }),
    prisma.contract.count({ where: { clientId } }),
    contas.length
      ? prisma.metaInsightDaily.count({ where: { adAccountId: { in: contas } } })
      : Promise.resolve(0),
  ]);

  if (!confirmado) {
    const perde: string[] = [];
    if (vendas) perde.push(`${vendas} venda(s) registrada(s)`);
    if (receitas) perde.push(`${receitas} lançamento(s) de receita`);
    if (contratos) perde.push(`${contratos} contrato(s)`);
    if (contas.length) {
      perde.push(
        `${contas.length} conta(s) de anúncio com ${dias} dia(s) de números`,
      );
    }

    return {
      precisaConfirmar:
        perde.length === 0
          ? `Apagar ${client.companyName} de vez? Não dá pra desfazer.`
          : `Apagar ${client.companyName} leva junto: ${perde.join(", ")}. ` +
            `Os números de meses já fechados vão mudar, e não dá pra desfazer. ` +
            `Se o cliente só saiu, o status "Cancelado" tira ele das telas e guarda o histórico.`,
    };
  }

  // A ordem importa: os filhos da conta de anúncio não têm regra de exclusão
  // no banco, então é aqui que eles saem. Em transação porque apagar metade
  // disso deixaria contas de anúncio órfãs e nenhuma tela saberia disso.
  await prisma.$transaction(
    async (tx) => {
      if (contas.length) {
        await tx.metaInsightDaily.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.metaLifetime.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.metaAdCreative.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.metaAdset.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.metaCampaign.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.balanceSnapshot.deleteMany({ where: { adAccountId: { in: contas } } });
        await tx.metaAdAccount.deleteMany({ where: { id: { in: contas } } });
      }
      await tx.client.delete({ where: { id: clientId } });
    },
    { timeout: 30_000, maxWait: 10_000 },
  );

  // Cliente removido é um churn — só não duplica se ele já tinha virado
  // Cancelado antes (aí o churn já foi contado na hora do cancelamento).
  if (client.status !== "CANCELADO") {
    await prisma.commercialEvent.create({
      data: {
        empresa: "AGENCIA",
        type: "CHURN",
        companyName: client.companyName,
        value: client.monthlyValue,
      },
    });
    revalidatePath("/comercial");
  }

  revalidatePath("/clientes");
  revalidatePath("/meta-ads");
  revalidatePath("/controle-vendas");
  redirect("/clientes");
}

const HistorySchema = z.object({
  note: z.string().min(1, "Escreva uma observação."),
});

export type HistoryFormState = { error?: string } | undefined;

export async function addClientHistory(
  clientId: string,
  _prevState: HistoryFormState,
  formData: FormData,
): Promise<HistoryFormState> {
  const user = await requireModuleAccess("clientes");
  const parsed = HistorySchema.safeParse({ note: formData.get("note") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message };
  }

  await prisma.clientHistory.create({
    data: { clientId, note: parsed.data.note, authorId: user.id },
  });
  revalidatePath(`/clientes/${clientId}`);
}

const AttachmentSchema = z.object({
  fileName: z.string().min(1, "Informe um nome para o anexo."),
  url: z.string().url("Informe um link válido."),
});

export type AttachmentFormState = { error?: string } | undefined;

export async function addClientAttachment(
  clientId: string,
  _prevState: AttachmentFormState,
  formData: FormData,
): Promise<AttachmentFormState> {
  const user = await requireModuleAccess("clientes");
  if (!(await clienteEDaCarteira(user, clientId))) {
    return { error: "Este cliente não está na sua carteira." };
  }
  const parsed = AttachmentSchema.safeParse({
    fileName: formData.get("fileName"),
    url: formData.get("url"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message };
  }

  await prisma.clientAttachment.create({
    data: { clientId, ...parsed.data },
  });
  revalidatePath(`/clientes/${clientId}`);
}

export async function deleteClientAttachment(
  clientId: string,
  attachmentId: string,
) {
  const user = await requireModuleAccess("clientes");
  if (!(await clienteEDaCarteira(user, clientId))) return;
  await prisma.clientAttachment.delete({ where: { id: attachmentId } });
  revalidatePath(`/clientes/${clientId}`);
}

export async function ensureClientsAccess() {
  return getCurrentUser();
}
