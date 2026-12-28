"use server";

import * as z from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { CARTEIRA } from "@/lib/carteira";
import { diaDaCasa } from "@/lib/dia-da-casa";
import { hojeDaCasa, registrarVisita } from "@/lib/visitas-registro";

// O que se faz na rota do dia: pôr uma loja nela, e registrar a visita na saída.

export type RespostaDaRota = { ok: true } | { ok: false; erro: string };

function revalidar(clientId: string) {
  revalidatePath("/relacionamento", "layout");
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${clientId}`);
}

const HORA = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const DATA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Dia e hora de Brasília (UTC-3 o ano todo): o servidor roda em UTC, e sem isto a visita das 14h cairia às 11h. */
const emBrasilia = (dia: string, hora: string) => new Date(`${dia}T${hora}:00-03:00`);

export async function porNaRota(clientId: string, hora: string): Promise<RespostaDaRota> {
  const user = await requireModuleAccess("relacionamento");
  if (!HORA.safeParse(hora).success) return { ok: false, erro: "Escolha um horário." };
  const loja = await prisma.client.findFirst({ where: { id: String(clientId), ...CARTEIRA }, select: { id: true, companyName: true } });
  if (!loja) return { ok: false, erro: "Loja não encontrada." };

  const hoje = diaDaCasa();
  const jaTem = await prisma.relRegistro.findFirst({
    where: { tipo: "visita", clientId: loja.id, status: { in: ["aberto", "andamento"] }, quando: { gte: emBrasilia(hoje, "00:00"), lte: emBrasilia(hoje, "23:59") } },
    select: { id: true },
  });
  if (jaTem) return { ok: false, erro: "Essa loja já está na rota de hoje." };

  await prisma.relRegistro.create({
    data: { tipo: "visita", clientId: loja.id, titulo: `Visita — ${loja.companyName}`, quando: emBrasilia(hoje, hora), responsavelId: user.id, criadoPorId: user.id },
  });
  revalidar(loja.id);
  return { ok: true };
}

const VisitaFeita = z.object({
  registroId: z.string().min(1),
  satisfacao: z.number().int().min(1).max(5),
  resumo: z.string().trim().max(2000),
  problema: z.string().trim().max(200),
  oportunidade: z.string().trim().max(200),
  proximaVisita: DATA.nullable(),
});
export type VisitaFeita = z.infer<typeof VisitaFeita>;

/**
 * "Visita feita": um formulário só, e cada resposta vai pro lugar dela — a visita na agenda e na loja, o problema em Problemas,
 * a oportunidade no funil. Antes eram quatro telas, e na calçada ninguém abre quatro telas.
 */
export async function concluirVisita(dados: VisitaFeita): Promise<RespostaDaRota> {
  const user = await requireModuleAccess("relacionamento");
  const lido = VisitaFeita.safeParse(dados);
  if (!lido.success) return { ok: false, erro: "Confira os campos e tente de novo." };
  const v = lido.data;
  if (v.proximaVisita && v.proximaVisita <= diaDaCasa()) return { ok: false, erro: "A próxima visita precisa ser depois de hoje." };

  const visita = await prisma.relRegistro.findFirst({
    where: { id: v.registroId, tipo: "visita", clientId: { not: null } },
    select: { id: true, clientId: true, descricao: true, client: { select: { companyName: true } } },
  });
  if (!visita?.clientId) return { ok: false, erro: "Essa visita não existe mais. Atualize a página." };
  const clientId = visita.clientId;
  const base = { clientId, responsavelId: user.id, criadoPorId: user.id };

  // Tudo ou nada: visita gravada sem o problema que o dono contou é pior que pedir pra apertar de novo.
  const gravou = await prisma.$transaction(async (tx) => {
    // O "ainda aberta" no `where` é o que impede o toque duplo de criar o problema duas vezes.
    const { count } = await tx.relRegistro.updateMany({
      where: { id: visita.id, status: { in: ["aberto", "andamento"] } },
      data: {
        status: "resolvido",
        feitoEm: new Date(),
        responsavelId: user.id,
        dados: { satisfacao: v.satisfacao, ...(v.resumo ? { resumo: v.resumo } : {}) },
        ...(v.resumo ? { descricao: visita.descricao ? `${visita.descricao}\n${v.resumo}` : v.resumo } : {}),
      },
    });
    if (count === 0) return false;
    if (v.problema) await tx.relRegistro.create({ data: { ...base, tipo: "intervencao", titulo: v.problema, prioridade: v.satisfacao <= 2 ? "alta" : "media" } });
    if (v.oportunidade) await tx.relRegistro.create({ data: { ...base, tipo: "oportunidade", titulo: v.oportunidade } });
    if (v.proximaVisita) {
      await tx.relRegistro.create({ data: { ...base, tipo: "visita", titulo: `Visita — ${visita.client?.companyName ?? "loja"}`, quando: emBrasilia(v.proximaVisita, "09:00") } });
    }
    return true;
  });
  // Já estava concluída (toque duplo, ou outra pessoa registrou): não é erro, e não grava de novo.
  if (gravou) await registrarVisita({ clientId, dia: hojeDaCasa(), nota: v.resumo || null, quemId: user.id });

  revalidar(clientId);
  return { ok: true };
}
