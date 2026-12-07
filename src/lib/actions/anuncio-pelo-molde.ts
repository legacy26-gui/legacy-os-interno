"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requireModuleAccess } from "@/lib/dal";
import { clienteEDaCarteira } from "@/lib/carteira";
import { criarPeloMolde, ID_DO_MOLDE, RAIOS, type ResultadoPeloMolde } from "@/lib/meta/anuncio-pelo-molde";
import { subirFoto as subirFotoNaConta } from "@/lib/meta/campanha-do-zero";

// As ações da tela "Anúncio novo" (passo a passo, pelo molde da agência) e da tela do molde.

async function podeNaLoja(clientId: string) {
  const user = await requireModuleAccess("clientes");
  if (typeof clientId !== "string" || !clientId) return null;
  if (!(await clienteEDaCarteira(user, clientId))) return null;
  return user;
}

async function seguro<T extends { ok: boolean; erro?: string }>(fazer: () => Promise<T>): Promise<T> {
  try {
    return await fazer();
  } catch (erro) {
    const digest = (erro as { digest?: unknown })?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_")) throw erro;
    console.error("[anuncio-pelo-molde]", erro);
    return { ok: false, erro: `Deu erro no servidor: ${(erro instanceof Error ? erro.message : String(erro)).slice(0, 200)}` } as T;
  }
}

export interface MoldeNaTela {
  objetivo: "leads" | "engajamento";
  orcamentoCents: number;
  idadeMin: number;
  idadeMax: number;
  genero: "todos" | "homens" | "mulheres";
  raioKm: number;
  boasVindas: string;
  mensagemPronta: string;
}

/** Só dono e gerência mexem no molde da agência (vale pra toda loja). */
export async function salvarMoldeDaAgencia(m: MoldeNaTela): Promise<{ ok: boolean; erro?: string }> {
  return seguro(async () => {
    const user = await requireModuleAccess("clientes");
    if (user.role !== "ADMIN" && user.role !== "GERENTE") return { ok: false, erro: "Só a direção muda o molde da agência." };
    const orc = Math.round(Number(m.orcamentoCents));
    if (!(orc >= 600 && orc <= 100_000)) return { ok: false, erro: "Orçamento por carro entre R$ 6 e R$ 1.000 por dia." };
    const iMin = Math.round(Number(m.idadeMin));
    const iMax = Math.round(Number(m.idadeMax));
    if (!(iMin >= 18 && iMax <= 65 && iMin < iMax)) return { ok: false, erro: "Idade entre 18 e 65, mínima menor que a máxima." };
    const dados = {
      objetivo: m.objetivo === "engajamento" ? "engajamento" : "leads",
      orcamentoCents: orc,
      idadeMin: iMin,
      idadeMax: iMax,
      genero: ["homens", "mulheres"].includes(m.genero) ? m.genero : "todos",
      raioKm: RAIOS.includes(Number(m.raioKm)) ? Number(m.raioKm) : 80,
      boasVindas: String(m.boasVindas ?? "").trim().slice(0, 300) || null,
      mensagemPronta: String(m.mensagemPronta ?? "").trim().slice(0, 300) || null,
    };
    await prisma.moldeDaAgencia.upsert({ where: { id: ID_DO_MOLDE }, create: { id: ID_DO_MOLDE, ...dados }, update: dados });
    revalidatePath("/meta-ads/molde");
    return { ok: true };
  });
}

/** Conta, página, WhatsApp e cidade padrão da loja (passo 1 da tela, uma vez por loja). */
export async function salvarConfigDaLoja(c: {
  clientId: string;
  contaId: string;
  paginaId: string;
  paginaNome: string | null;
  whatsapp: string | null;
  cidade: { chave: string; nome: string } | null;
  raioKm: number | null;
}): Promise<{ ok: boolean; erro?: string }> {
  return seguro(async () => {
    if (!(await podeNaLoja(c.clientId))) return { ok: false, erro: "Esta loja não está na sua carteira." };
    const conta = await prisma.metaAdAccount.findFirst({ where: { id: String(c.contaId), clientId: c.clientId, active: true }, select: { id: true } });
    if (!conta) return { ok: false, erro: "Escolha a conta de anúncio da loja." };
    if (!/^\d{5,30}$/.test(String(c.paginaId ?? ""))) return { ok: false, erro: "Escolha a página da loja." };
    const antes = await prisma.anuncioDaLoja.findUnique({ where: { clientId: c.clientId }, select: { contaId: true, campanhaId: true } });
    const dados = {
      contaId: conta.id,
      paginaId: String(c.paginaId),
      paginaNome: c.paginaNome ? String(c.paginaNome).slice(0, 120) : null,
      whatsapp: c.whatsapp && /^\d{10,15}$/.test(c.whatsapp) ? c.whatsapp : null,
      cidadeChave: c.cidade?.chave ? String(c.cidade.chave) : null,
      cidadeNome: c.cidade?.nome ? String(c.cidade.nome).slice(0, 120) : null,
      raioKm: RAIOS.includes(Number(c.raioKm)) ? Number(c.raioKm) : null,
      // Trocou de conta: a campanha guardada é da conta velha.
      campanhaId: antes && antes.contaId === conta.id ? antes.campanhaId : null,
    };
    await prisma.anuncioDaLoja.upsert({ where: { clientId: c.clientId }, create: { clientId: c.clientId, ...dados }, update: dados });
    revalidatePath(`/meta-ads/${c.clientId}/anuncio-novo`);
    return { ok: true };
  });
}

/** Uma foto do computador → biblioteca de imagens da conta da loja (devolve o hash). */
export async function subirFotoDaLoja(formData: FormData): Promise<{ ok: boolean; erro?: string; hash?: string }> {
  return seguro(async () => {
    const clientId = String(formData.get("clientId") ?? "");
    const arquivo = formData.get("foto");
    if (!(await podeNaLoja(clientId))) return { ok: false, erro: "Esta loja não está na sua carteira." };
    if (!(arquivo instanceof File)) return { ok: false, erro: "Não veio foto." };
    if (arquivo.size > 30 * 1024 * 1024) return { ok: false, erro: "Foto grande demais (máx. 30 MB)." };
    const cfg = await prisma.anuncioDaLoja.findUnique({ where: { clientId }, select: { contaId: true } });
    const conta = cfg ? await prisma.metaAdAccount.findFirst({ where: { id: cfg.contaId, clientId, active: true }, select: { metaAccountId: true } }) : null;
    if (!conta) return { ok: false, erro: "Configure a loja antes (passo 1)." };
    const hash = await subirFotoNaConta(conta.metaAccountId, Buffer.from(await arquivo.arrayBuffer()), arquivo.name || "foto.jpg");
    return hash ? { ok: true, hash } : { ok: false, erro: "A Meta não aceitou essa foto (use JPG ou PNG)." };
  });
}

export async function criarAnuncioNovo(p: {
  clientId: string;
  carro: string;
  titulo?: string | null;
  legenda: string;
  hashes: string[];
  video: { videoId: string; capaHash?: string | null } | null;
  cidade: { chave: string; nome: string } | null;
  raioKm: number | null;
  campanhaId?: string | null;
  adsetId?: string | null;
  ajustes?: { orcamentoCents?: number | null; idadeMin?: number | null; idadeMax?: number | null; genero?: string | null; nomeConjunto?: string | null } | null;
  posicionamento?: { feed: string; stories: string } | null;
  campanhaNova?: { nome: string; objetivo: "leads" | "engajamento"; orcamentoCampanhaCents?: number | null } | null;
}): Promise<ResultadoPeloMolde> {
  return seguro<ResultadoPeloMolde>(async () => {
    const user = await podeNaLoja(p.clientId);
    if (!user) return { ok: false, erro: "Esta loja não está na sua carteira." };
    const r = await criarPeloMolde({
      clientId: p.clientId,
      carro: String(p.carro ?? ""),
      titulo: p.titulo ? String(p.titulo).slice(0, 120) : null,
      legenda: String(p.legenda ?? ""),
      hashes: Array.isArray(p.hashes) ? p.hashes.map(String).slice(0, 10) : [],
      video: p.video?.videoId ? { videoId: String(p.video.videoId), capaHash: p.video.capaHash ? String(p.video.capaHash) : null } : null,
      cidade: p.cidade?.chave ? { chave: String(p.cidade.chave), nome: String(p.cidade.nome ?? "") } : null,
      raioKm: p.raioKm,
      campanhaId: p.campanhaId ? String(p.campanhaId) : null,
      adsetId: p.adsetId ? String(p.adsetId) : null,
      ajustes: p.ajustes ?? null,
      campanhaNova: p.campanhaNova?.nome ? { nome: String(p.campanhaNova.nome).slice(0, 200), objetivo: p.campanhaNova.objetivo === "engajamento" ? "engajamento" : "leads", orcamentoCampanhaCents: Number(p.campanhaNova.orcamentoCampanhaCents) || null } : null,
      posicionamento: p.posicionamento?.feed && p.posicionamento?.stories ? { feed: String(p.posicionamento.feed), stories: String(p.posicionamento.stories) } : null,
      pedidoPor: user.name,
      quemId: user.id,
    });
    revalidatePath(`/meta-ads/${p.clientId}`);
    return r;
  });
}

/** Com qual usuário o sistema entra na Meta (pra explicar página liberada que não aparece). */
export async function acessoDoSistemaNaMeta(): Promise<string> {
  await requireModuleAccess("clientes");
  const { quemSouNaMeta } = await import("@/lib/meta/campanha-do-zero");
  return quemSouNaMeta();
}

/** A página pelo ID ou link do Facebook (quando ela não aparece na lista): confere na Meta e devolve id + nome. */
export async function paginaPorId(clientId: string, texto: string): Promise<{ ok: boolean; erro?: string; id?: string; nome?: string }> {
  return seguro(async () => {
    if (!(await podeNaLoja(clientId))) return { ok: false, erro: "Esta loja não está na sua carteira." };
    const { paginaPeloLink, quemSouNaMeta } = await import("@/lib/meta/campanha-do-zero");
    const r = await paginaPeloLink(String(texto ?? ""));
    if (r.ok) return { ok: true, id: r.id, nome: r.nome };
    return { ok: false, erro: `A Meta não abriu essa página pelo acesso do sistema (${r.erro.slice(0, 160)}). Acesso usado: ${await quemSouNaMeta()}.` };
  });
}

/** Tela 1: só a campanha. */
export async function criarCampanhaNaTela(clientId: string, c: { nome: string; objetivo: "leads" | "engajamento"; cboCents: number | null }) {
  return seguro<{ ok: true; id: string } | { ok: false; erro: string }>(async () => {
    const user = await podeNaLoja(clientId);
    if (!user) return { ok: false, erro: "Esta loja não está na sua carteira." };
    const { criarSoCampanha } = await import("@/lib/meta/anuncio-pelo-molde");
    const r = await criarSoCampanha(clientId, { nome: String(c.nome ?? ""), objetivo: c.objetivo === "engajamento" ? "engajamento" : "leads", cboCents: Number(c.cboCents) || null });
    if (r.ok) await prisma.metaAcao.create({ data: { clientId, quemId: user.id, tipo: "criacao", nivel: "campanha", objetoId: r.id, nome: c.nome, statusPedido: "PAUSED", ok: true, origem: "sistema", pedidoPor: user.name } }).catch(() => null);
    revalidatePath(`/meta-ads/${clientId}`);
    return r;
  });
}

/** Tela 2: só o conjunto (quantos quiser). */
export async function criarConjuntoNaTela(
  clientId: string,
  c: { campanhaId: string; nome: string; orcamentoCents: number | null; idadeMin: number; idadeMax: number; genero: string; cidade: { chave: string; nome: string } | null; raioKm: number },
) {
  return seguro<{ ok: true; id: string; avisos?: string[] } | { ok: false; erro: string }>(async () => {
    const user = await podeNaLoja(clientId);
    if (!user) return { ok: false, erro: "Esta loja não está na sua carteira." };
    if (!c.cidade?.chave) return { ok: false, erro: "Escolha onde o conjunto vai mostrar (cidade, estado ou Brasil)." };
    const { criarSoConjunto } = await import("@/lib/meta/anuncio-pelo-molde");
    const genero = (["homens", "mulheres"].includes(c.genero) ? c.genero : "todos") as "todos" | "homens" | "mulheres";
    const r = await criarSoConjunto(clientId, { campanhaId: String(c.campanhaId), nome: String(c.nome ?? ""), orcamentoCents: Number(c.orcamentoCents) || null, idadeMin: Number(c.idadeMin), idadeMax: Number(c.idadeMax), genero, cidade: { chave: String(c.cidade.chave), nome: String(c.cidade.nome ?? "") }, raioKm: Number(c.raioKm) });
    if (r.ok) await prisma.metaAcao.create({ data: { clientId, quemId: user.id, tipo: "criacao", nivel: "conjunto", objetoId: r.id, nome: c.nome, statusPedido: "PAUSED", ok: true, origem: "sistema", pedidoPor: user.name } }).catch(() => null);
    revalidatePath(`/meta-ads/${clientId}`);
    return r;
  });
}
