import "server-only";

import { prisma } from "@/lib/prisma";
import { CARTEIRA } from "@/lib/carteira";
import { diaDaCasaComoData, segundaDaSemana } from "@/lib/dia-da-casa";
import { ehIgor } from "@/lib/permissions";
import { montarPainelDoDia } from "@/lib/meta/painel-do-dia";
import { AVISOS_DE_CANSACO_LIGADOS } from "@/lib/meta/criativo-cansado";
import { bloco, mensagem, SEPARA_BLOCOS } from "@/lib/whatsapp/formato";
import { blocoDosOnboardings } from "@/lib/onboarding/avisos";
import { blocoDoRelacionamento } from "@/lib/relacionamento/aviso-da-manha";

// O que entra na mensagem das 8h30, além das tarefas (ver robo.ts):
//
//   • gestora (quem tem carteira): o resumo da carteira dela — lojas pra conferir, verba, relatórios da semana.
//   • Igor: as gravações e entregas do dia, com o jeito de marcar "enviei" (que avisa o gestor da loja).
//
// Tudo DETERMINÍSTICO: os mesmos números do Meu Dia (montarPainelDoDia), escritos em frase. Nenhuma IA entra aqui,
// então nenhum número pode sair inventado.

const lista = (nomes: string[], max = 5) => (nomes.length <= max ? nomes.join(", ") : `${nomes.slice(0, max).join(", ")} e mais ${nomes.length - max}`);
const dd = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** O resumo da carteira de uma gestora, ou null se ela não tem loja. */
export async function resumoDaGestora(userId: string, agora: Date): Promise<string | null> {
  const clientes = await prisma.client.findMany({
    where: { ...CARTEIRA, managerId: userId },
    select: { id: true, companyName: true, metaAdAccounts: { where: { active: true }, select: { id: true } } },
    orderBy: { companyName: "asc" },
  });
  if (clientes.length === 0) return null;

  const painel = await montarPainelDoDia(clientes.map((c) => c.id), agora);
  const cobrancaVencida = painel.lojas.filter((l) => l.veredito.pedido === "vencido");
  const semSaldo = painel.lojas.filter((l) => (l.veredito.tom === "sem-saldo" || l.veredito.tom === "acabando") && l.veredito.pedido !== "vencido");
  const aguardando = painel.lojas.filter((l) => l.veredito.tom === "aguardando");
  const acelerado = painel.lojas.filter((l) => l.projecao.ritmo === "acelerado");
  const parado = painel.lojas.filter((l) => l.projecao.ritmo === "parado");
  const artes = AVISOS_DE_CANSACO_LIGADOS ? painel.criativos.filter((c) => c.diagnostico.estado === "cansado") : [];

  const linhas: string[] = [];

  const verba: string[] = [];
  for (const l of cobrancaVencida) verba.push(`• ${l.nome} — cobrei o Pix e não veio`);
  for (const l of semSaldo) verba.push(`• ${l.nome} — ${l.veredito.tom === "sem-saldo" ? "sem saldo" : l.diasDeSaldo ? `saldo pra ${l.diasDeSaldo}` : "saldo acabando"}`);
  if (aguardando.length) verba.push(`• ${aguardando.length === 1 ? "1 loja esperando" : `${aguardando.length} lojas esperando`} a verba cair (${lista(aguardando.map((l) => l.nome), 3)})`);
  if (acelerado.length) verba.push(`• gastando acima do combinado: ${lista(acelerado.map((l) => l.nome), 4)}`);
  if (parado.length) verba.push(`• verba sobrando: ${lista(parado.map((l) => l.nome), 4)}`);
  linhas.push(verba.length ? `💰 *Verba*\n${verba.join("\n")}` : `💰 Verba: tudo certo ✅`);

  if (artes.length) linhas.push(`🎨 Artes cansadas: *${artes.length}* (${lista([...new Set(artes.map((a) => a.loja))], 4)})`);

  // Relatórios da semana: só lojas com conta de anúncio (sem conta não há número pra mandar).
  const comConta = clientes.filter((c) => c.metaAdAccounts.length > 0);
  if (comConta.length) {
    const semana = segundaDaSemana(agora);
    const enviados = new Set((await prisma.relatorioEnviado.findMany({ where: { semana, clientId: { in: comConta.map((c) => c.id) } }, select: { clientId: true } })).map((e) => e.clientId));
    const faltam = comConta.filter((c) => !enviados.has(c.id));
    const dow = diaDaCasaComoData(agora).getUTCDay(); // 1 = segunda
    if (faltam.length === 0) linhas.push(`📊 Relatórios da semana: todos enviados ✅`);
    else if (dow === 1) linhas.push(`📊 Relatórios: *hoje é dia* — ${faltam.length} ${faltam.length === 1 ? "loja" : "lojas"} (o robô manda)`);
    else linhas.push(`📊 *Relatório pendente* (${faltam.length})\n${faltam.slice(0, 6).map((c) => `• ${c.companyName}`).join("\n")}${faltam.length > 6 ? `\n• e mais ${faltam.length - 6}` : ""}`);
  }
  return bloco("🏪", "Sua carteira", [linhas.join("\n\n")], { conta: `${clientes.length} ${clientes.length === 1 ? "loja" : "lojas"}`, dica: "Detalhes no Meu Dia" });
}

/** As gravações e entregas do dia do Igor, ou null se não há nada. */
export async function resumoDoIgor(agora: Date): Promise<string | null> {
  const hoje = diaDaCasaComoData(agora);
  const amanha = new Date(hoje.getTime() + 86_400_000);
  // A hora da gravação é guardada como foi digitada na tela (relógio de Brasília, sem fuso): o dia vai de 00:00 a 24:00 "UTC".
  const inicioBr = hoje;
  const [aEntregar, gravacoesDeHoje] = await Promise.all([
    prisma.gravacao.findMany({
      where: { entregueEm: null, entregaEm: { lt: amanha } },
      select: { loja: true, quantidade: true, gravadoEm: true, entregaEm: true },
      orderBy: { entregaEm: "asc" },
    }),
    prisma.gravacao.findMany({
      where: { gravadoEm: { gte: inicioBr, lt: new Date(inicioBr.getTime() + 86_400_000) } },
      select: { loja: true, quantidade: true, gravadoEm: true },
      orderBy: { gravadoEm: "asc" },
    }),
  ]);
  if (aEntregar.length === 0 && gravacoesDeHoje.length === 0) return null;

  const q = (n: number) => `${n} ${n === 1 ? "carro" : "carros"}`;
  const partes: string[] = [];
  if (gravacoesDeHoje.length) {
    const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
    partes.push(bloco("🎥", "Gravações de hoje", gravacoesDeHoje.map((g) => `🕘 *${hora(g.gravadoEm)}* · ${g.loja} — ${q(g.quantidade)}`), { conta: gravacoesDeHoje.length, dica: "Gravou? Responde gravado Vilela (ou gravado tudo)" }));
  }
  const cobranca = textoDaCobranca(aEntregar, hoje);
  if (cobranca) partes.push(cobranca);
  return partes.join(SEPARA_BLOCOS);
}

/**
 * A cobrança das entregas (gravou segunda → entrega terça). Pra HOJE: lembrete. Atrasada: cobrança séria, com quantos dias.
 * Usada às 8h30 e às 17h (duas vezes por dia, pedido do Guilherme).
 */
export function textoDaCobranca(aEntregar: { loja: string; quantidade: number; gravadoEm: Date; entregaEm: Date }[], hoje: Date): string | null {
  if (aEntregar.length === 0) return null;
  const q = (n: number) => `${n} ${n === 1 ? "carro" : "carros"}`;
  const gravada = (g: { gravadoEm: Date }) => dd(g.gravadoEm);
  const diaDaEntrega = (g: { entregaEm: Date }) => diaDaCasaComoData(g.entregaEm).getTime();
  const atrasadas = aEntregar.filter((g) => diaDaEntrega(g) < hoje.getTime());
  const deHoje = aEntregar.filter((g) => diaDaEntrega(g) >= hoje.getTime());
  const partes: string[] = [];
  if (atrasadas.length) {
    partes.push(
      bloco(
        "🚨",
        "Entregas atrasadas",
        [
          ...atrasadas.map((g) => {
            const dias = Math.round((hoje.getTime() - diaDaEntrega(g)) / 86_400_000);
            return `🔴 *${g.loja}* — ${q(g.quantidade)}\n      _gravada ${gravada(g)} · *${dias} ${dias === 1 ? "dia" : "dias"} de atraso*_`;
          }),
          "",
          "A loja está esperando esse material pra anunciar. *Entrega hoje, sem falta.*",
        ],
        { conta: atrasadas.length },
      ),
    );
  }
  if (deHoje.length) {
    partes.push(bloco("📦", "Entregar hoje", deHoje.map((g) => `🟡 *${g.loja}* — ${q(g.quantidade)}\n      _gravada ${gravada(g)}_`), { conta: deHoje.length }));
  }
  partes[partes.length - 1] += `\n\n👉 _Mandou? Responde entregue Vilela (ou entregue tudo)_`;
  return partes.join(SEPARA_BLOCOS);
}

/** A cobrança das 17h pro Igor: só o que ainda não foi entregue (vence hoje ou já venceu). */
export async function cobrancaDaTardeDoIgor(agora: Date): Promise<string | null> {
  const hoje = diaDaCasaComoData(agora);
  const amanha = new Date(hoje.getTime() + 86_400_000);
  const aEntregar = await prisma.gravacao.findMany({
    where: { entregueEm: null, entregaEm: { lt: amanha } },
    select: { loja: true, quantidade: true, gravadoEm: true, entregaEm: true },
    orderBy: { entregaEm: "asc" },
  });
  const t = textoDaCobranca(aEntregar, hoje);
  return t ? mensagem(`⏰ *Vídeos ainda não entregues*\n_cobrança das 17h_`, t.split(SEPARA_BLOCOS)) : null;
}

/** O que entra na mensagem das 8h30 de uma pessoa, além das tarefas. */
export async function extrasDaManha(userId: string, agora: Date): Promise<string | null> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { name: true, email: true, role: true } });
  if (!u) return null;
  const partes: string[] = [];
  const g = await resumoDaGestora(userId, agora);
  if (g) partes.push(g);
  if (ehIgor(u.email)) {
    const i = await resumoDoIgor(agora);
    if (i) partes.push(i);
  }
  const rel = await blocoDoRelacionamento(u, agora).catch(() => null);
  if (rel) partes.push(rel);
  // Onboardings atrasados/parados: entram na mesma mensagem do dono e da Andrielli (antes era uma mensagem por loja).
  const onb = await blocoDosOnboardings(u, agora).catch(() => null);
  if (onb) partes.push(onb);
  return partes.length ? partes.join(SEPARA_BLOCOS) : null;
}
