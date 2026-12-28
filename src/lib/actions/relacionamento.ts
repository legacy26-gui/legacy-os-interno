"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { ehTipo, type DadosRel, type PrioridadeRel, type StatusRel } from "@/lib/relacionamento/tipos";

// As ações do Legacy Relationship (a tela). O WhatsApp grava pelo mesmo modelo, em src/lib/relacionamento/do-whatsapp.ts.

export interface NovoRegistro {
  tipo: string;
  clientId: string | null;
  titulo: string;
  descricao?: string | null;
  prioridade?: PrioridadeRel;
  quando?: string | null;
  responsavelId?: string | null;
  status?: StatusRel;
  dados?: DadosRel;
}

const STATUS_OK = ["aberto", "andamento", "resolvido", "cancelado"];
const PRIO_OK = ["alta", "media", "baixa"];

function limpar(d: DadosRel | undefined): Prisma.InputJsonValue | undefined {
  if (!d) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = typeof v === "string" ? v.slice(0, 2000) : v;
  }
  return out as Prisma.InputJsonValue;
}

function revalidar(clientId?: string | null) {
  revalidatePath("/relacionamento", "layout");
  if (clientId) {
    revalidatePath(`/relacionamento/clientes/${clientId}`);
    revalidatePath(`/clientes/${clientId}`);
  }
}

export async function criarRegistro(n: NovoRegistro): Promise<{ ok: boolean; erro?: string; id?: string }> {
  const user = await requireModuleAccess("relacionamento");
  if (!ehTipo(n.tipo)) return { ok: false, erro: "Tipo inválido." };
  const titulo = String(n.titulo ?? "").trim().slice(0, 200);
  if (titulo.length < 2) return { ok: false, erro: "Escreva um título." };
  if (n.clientId && !(await prisma.client.findUnique({ where: { id: n.clientId }, select: { id: true } }))) return { ok: false, erro: "Loja não encontrada." };
  const quando = n.quando ? new Date(n.quando) : null;
  const status = n.status && STATUS_OK.includes(n.status) ? n.status : "aberto";
  const r = await prisma.relRegistro.create({
    data: {
      tipo: n.tipo,
      clientId: n.clientId || null,
      titulo,
      descricao: n.descricao?.trim().slice(0, 5000) || null,
      prioridade: n.prioridade && PRIO_OK.includes(n.prioridade) ? n.prioridade : "media",
      quando: quando && !isNaN(quando.getTime()) ? quando : null,
      status,
      feitoEm: status === "resolvido" ? new Date() : null,
      responsavelId: n.responsavelId || user.id,
      dados: limpar(n.dados),
      origem: "sistema",
      criadoPorId: user.id,
    },
  });
  revalidar(n.clientId);
  return { ok: true, id: r.id };
}

export async function atualizarRegistro(
  id: string,
  m: { status?: StatusRel; prioridade?: PrioridadeRel; quando?: string | null; responsavelId?: string | null; descricao?: string | null; titulo?: string; dados?: DadosRel },
): Promise<{ ok: boolean; erro?: string }> {
  await requireModuleAccess("relacionamento");
  const atual = await prisma.relRegistro.findUnique({ where: { id }, select: { clientId: true, dados: true, status: true } });
  if (!atual) return { ok: false, erro: "Registro não encontrado." };
  const data: Prisma.RelRegistroUpdateInput = {};
  if (m.status && STATUS_OK.includes(m.status)) {
    data.status = m.status;
    if (m.status === "resolvido" && atual.status !== "resolvido") data.feitoEm = new Date();
    if (m.status !== "resolvido") data.feitoEm = null;
  }
  if (m.prioridade && PRIO_OK.includes(m.prioridade)) data.prioridade = m.prioridade;
  if (m.quando !== undefined) {
    const q = m.quando ? new Date(m.quando) : null;
    data.quando = q && !isNaN(q.getTime()) ? q : null;
  }
  if (m.responsavelId !== undefined) data.responsavel = m.responsavelId ? { connect: { id: m.responsavelId } } : { disconnect: true };
  if (m.descricao !== undefined) data.descricao = m.descricao?.trim().slice(0, 5000) || null;
  if (m.titulo !== undefined && m.titulo.trim().length >= 2) data.titulo = m.titulo.trim().slice(0, 200);
  if (m.dados) data.dados = limpar({ ...((atual.dados as DadosRel | null) ?? {}), ...m.dados });
  await prisma.relRegistro.update({ where: { id }, data });
  revalidar(atual.clientId);
  return { ok: true };
}

export async function apagarRegistro(id: string): Promise<{ ok: boolean }> {
  const user = await requireModuleAccess("relacionamento");
  const r = await prisma.relRegistro.findUnique({ where: { id }, select: { clientId: true, criadoPorId: true } });
  if (!r) return { ok: false };
  if (r.criadoPorId !== user.id && user.role !== "ADMIN") return { ok: false };
  await prisma.relRegistro.delete({ where: { id } });
  revalidar(r.clientId);
  return { ok: true };
}

/** Dados do proprietário (ficha 360°). */
export async function salvarDono(clientId: string, d: { donoNome?: string | null; donoAniversario?: string | null; lojaAniversario?: string | null }) {
  await requireModuleAccess("relacionamento");
  const data = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T12:00:00Z`) : null);
  await prisma.client.update({
    where: { id: clientId },
    data: { donoNome: d.donoNome?.trim().slice(0, 120) || null, donoAniversario: data(d.donoAniversario), lojaAniversario: data(d.lojaAniversario) },
  });
  revalidar(clientId);
  return { ok: true };
}

/** Arrastar no quadro: onboarding (Novo / Em implantação / No ar / Finalizado) ou registro (aberto / andamento / resolvido). */
export async function moverNoQuadro(quadro: "onboarding" | "registro", id: string, destino: string): Promise<{ ok: boolean }> {
  if (quadro === "registro") return atualizarRegistro(String(id), { status: destino as StatusRel });
  await podeNoOnboarding();
  const data =
    destino === "FINALIZADO" ? { status: "CONCLUIDO" as const, finalizadoEm: new Date() }
    : destino === "NOVO" || destino === "EM_ANDAMENTO" || destino === "CONCLUIDO" ? { status: destino as "NOVO" | "EM_ANDAMENTO" | "CONCLUIDO", finalizadoEm: null }
    : null;
  if (!data) return { ok: false };
  await prisma.clientOnboarding.update({ where: { id: String(id) }, data });
  revalidatePath("/relacionamento", "layout");
  revalidatePath("/formularios");
  return { ok: true };
}

/** Encantamento: as datas da loja (dono, loja, e outras que se repetem todo ano). */
export async function salvarDatasDaLoja(clientId: string, d: { donoNome: string; donoAniversario: string; lojaAniversario: string; outras: { rotulo: string; data: string }[] }) {
  await requireModuleAccess("relacionamento");
  const ok = (s?: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
  const data = (s?: string | null) => (ok(s) ? new Date(`${s}T12:00:00Z`) : null);
  const outras = (Array.isArray(d.outras) ? d.outras : [])
    .map((o) => ({ rotulo: String(o.rotulo ?? "").trim().slice(0, 80), data: ok(o.data) }))
    .filter((o): o is { rotulo: string; data: string } => !!o.rotulo && !!o.data)
    .slice(0, 20);
  await prisma.client.update({
    where: { id: clientId },
    data: { donoNome: d.donoNome?.trim().slice(0, 120) || null, donoAniversario: data(d.donoAniversario), lojaAniversario: data(d.lojaAniversario), datasEspeciais: outras },
  });
  revalidar(clientId);
  return { ok: true };
}

/**
 * Iniciar onboarding na mão (sem esperar o formulário): um nome por linha. Liga à loja da carteira de mesmo nome, se houver.
 * Nasce em "Novos"; o formulário da loja pode ser mandado depois pelos Formulários.
 */
export async function iniciarOnboardings(texto: string): Promise<{ ok: boolean; criados: string[]; jaTinha: string[] }> {
  await podeNoOnboarding();
  const nomes = [...new Set(String(texto ?? "").split(/\n|,|;/).map((n) => n.trim()).filter((n) => n.length >= 2))].slice(0, 20);
  const criados: string[] = [];
  const jaTinha: string[] = [];
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const clientes = await prisma.client.findMany({ select: { id: true, companyName: true, contactName: true, phone: true, city: true } });
  const abertos = await prisma.clientOnboarding.findMany({ where: { finalizadoEm: null, status: { not: "CONCLUIDO" } }, select: { companyName: true } });
  for (const nome of nomes) {
    if (abertos.some((a) => norm(a.companyName) === norm(nome))) { jaTinha.push(nome); continue; }
    const c = clientes.find((x) => norm(x.companyName) === norm(nome)) ?? clientes.find((x) => norm(x.companyName).includes(norm(nome)) || norm(nome).includes(norm(x.companyName)));
    await prisma.clientOnboarding.create({
      data: { companyName: c?.companyName ?? nome, contactName: c?.contactName || "—", phone: c?.phone ?? null, city: c?.city ?? null, answers: { origem: "iniciado no Legacy Relationship" }, clientId: c?.id ?? null, status: "NOVO" },
    });
    criados.push(c?.companyName ?? nome);
  }
  revalidatePath("/relacionamento", "layout");
  revalidatePath("/formularios");
  return { ok: true, criados, jaTinha };
}

/** Onboarding é mexido tanto pela aba Onboarding (módulo formularios) quanto pelo Relationship. */
async function podeNoOnboarding() {
  const { getCurrentUser } = await import("@/lib/dal");
  const { canAccessModule } = await import("@/lib/permissions");
  const u = await getCurrentUser();
  if (!u || !(canAccessModule(u.role, "formularios", u.email) || canAccessModule(u.role, "relacionamento", u.email))) throw new Error("Sem acesso ao onboarding.");
  return u;
}
