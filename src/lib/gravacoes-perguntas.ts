import "server-only";

import { prisma } from "@/lib/prisma";
import { dobrar, lerDiaFuturo, diaDeBrasilia, somarDias } from "@/lib/datas-da-conversa";
import { bloco, mensagem } from "@/lib/whatsapp/formato";

// Perguntas de quem grava (Igor) no WhatsApp: "quais as gravações de segunda?", "o que tenho amanhã?", "o que falta
// entregar?", "gravações da semana". A hora é guardada como foi digitada na tela (relógio de Brasília), por isso o UTC.

const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" });
const dd = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const q = (n: number) => `${n} ${n === 1 ? "carro" : "carros"}`;

export function ehPerguntaDeGravacao(texto: string): boolean {
  const t = dobrar(texto);
  return /\b(gravac|gravar|gravo|gravamos|agenda|entregar|entrega|pendente|tenho (hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado))/.test(t) &&
    (/\?|\b(quais|qual|quantas|quantos|o que|oque|tem|tenho|falta|faltam|mostra|lista|agenda|semana|hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo)\b|\d{1,2}\/\d{1,2}/.test(t));
}

export async function responderSobreGravacoes(texto: string, agora: Date): Promise<string> {
  const t = dobrar(texto);
  const hoje = diaDeBrasilia(agora);
  const dia0 = (x: { y: number; m: number; d: number }) => new Date(Date.UTC(x.y, x.m - 1, x.d));

  // "o que falta entregar" / "pendentes"
  if (/\b(entregar|entrega|pendente|falta|atrasad)/.test(t) && !/\bgravac|gravar\b/.test(t.replace(/entrega/g, ""))) {
    const p = await prisma.gravacao.findMany({ where: { entregueEm: null, gravadoEm: { lt: agora } }, orderBy: { gravadoEm: "asc" }, select: { loja: true, quantidade: true, gravadoEm: true } });
    if (!p.length) return "📦 Nada pendente de entrega. Tudo entregue! ✅";
    return mensagem(`📦 *Falta entregar*`, [bloco("🎬", "Gravações sem entrega", p.map((g) => `• *${g.loja}* — ${q(g.quantidade)} _(gravada ${dd(g.gravadoEm)})_`), { conta: p.length, dica: "Mandou? Responde entregue + nome da loja" })]);
  }

  // Semana: de hoje até 6 dias pra frente (ou "semana que vem").
  if (/\bsemana\b/.test(t)) {
    const inicio = /\bque vem|proxima\b/.test(t) ? dia0(somarDias(hoje, ((1 - hoje.dow + 7) % 7) || 7)) : dia0(hoje);
    const fim = new Date(inicio.getTime() + 7 * 86_400_000);
    const gs = await prisma.gravacao.findMany({ where: { gravadoEm: { gte: inicio, lt: fim } }, orderBy: { gravadoEm: "asc" }, select: { loja: true, quantidade: true, gravadoEm: true, gravadaOk: true, entregueEm: true } });
    if (!gs.length) return `📅 Nenhuma gravação agendada de ${dd(inicio)} a ${dd(new Date(fim.getTime() - 86_400_000))}.`;
    const porDia = new Map<string, typeof gs>();
    for (const g of gs) porDia.set(dd(g.gravadoEm), [...(porDia.get(dd(g.gravadoEm)) ?? []), g]);
    return mensagem(`📅 *Gravações da semana*`, [...porDia.entries()].map(([d, l]) => bloco("🗓️", `${SEMANA[l[0].gravadoEm.getUTCDay()]} ${d}`, l.map(linha), { conta: l.length })));
  }

  const alvo = lerDiaFuturo(t, agora) ?? hoje;
  // "segunda" já passou nesta semana e a pessoa pode querer a desta: se tem gravação na segunda passada e nenhuma na próxima, mostra a passada.
  let inicio = dia0(alvo);
  let gs = await gravacoesDoDia(inicio);
  if (!gs.length && /\b(segunda|terca|quarta|quinta|sexta|sabado|domingo)\b/.test(t)) {
    const passada = new Date(inicio.getTime() - 7 * 86_400_000);
    const gp = await gravacoesDoDia(passada);
    if (gp.length) { inicio = passada; gs = gp; }
  }
  const rot = `${SEMANA[inicio.getUTCDay()]} ${dd(inicio)}`;
  if (!gs.length) return `📅 Nenhuma gravação agendada pra ${rot}.`;
  return mensagem(`📅 *Gravações de ${rot}*`, [bloco("🎥", "Agenda", gs.map(linha), { conta: gs.length, dica: "Gravou? Responde gravado + nome da loja" })]);
}

function gravacoesDoDia(inicio: Date) {
  return prisma.gravacao.findMany({ where: { gravadoEm: { gte: inicio, lt: new Date(inicio.getTime() + 86_400_000) } }, orderBy: { gravadoEm: "asc" }, select: { loja: true, quantidade: true, gravadoEm: true, gravadaOk: true, entregueEm: true } });
}

function linha(g: { loja: string; quantidade: number; gravadoEm: Date; gravadaOk: Date | null; entregueEm: Date | null }) {
  const st = g.entregueEm ? " ✅ entregue" : g.gravadaOk ? " 🎬 gravado" : "";
  return `🕘 *${hora(g.gravadoEm)}* · ${g.loja} — ${q(g.quantidade)}${st}`;
}
