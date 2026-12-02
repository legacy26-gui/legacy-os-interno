import "server-only";

import { prisma } from "@/lib/prisma";
import { escreverNaGraph, escritaLiberada } from "./escrever-na-graph";
import {
  BOTAO_DO_WHATSAPP,
  camposDaCampanha,
  camposDoConjunto,
  criarCriativo,
  mensagemProntaDoCarro,
  modeloDeConversa,
  specDoCriativo,
  type Objetivo,
} from "./campanha-do-zero";
import { esperarVideo, specDeVideo } from "./video";
import type { EdicaoDoPublico, GeneroDoPublico } from "./publico-puro";
import { linkDoGerenciador } from "./rascunho-anuncio";

// ANÚNCIO NOVO PELO MOLDE DA AGÊNCIA — sem duplicar nada que já existe na Meta.
//
// O molde é ÚNICO (decisão do Guilherme, 02/12/2026): objetivo, orçamento por conjunto, idade, gênero, raio e a conversa do
// WhatsApp são iguais pra toda loja. Por loja, só o que é dela: conta de anúncio, página, número do WhatsApp, a campanha
// onde os carros entram (criada sozinha no primeiro anúncio) e a cidade padrão.
//
// Cada carro = um conjunto novo (nome do carro, cidade escolhida) + um anúncio dentro. Tudo nasce PAUSADO.

export const ID_DO_MOLDE = "agencia";
export const RAIOS = [17, 25, 30, 40, 50, 65, 80];

export async function lerMolde() {
  return (
    (await prisma.moldeDaAgencia.findUnique({ where: { id: ID_DO_MOLDE } })) ?? {
      id: ID_DO_MOLDE,
      objetivo: "leads",
      orcamentoCents: 2000,
      idadeMin: 25,
      idadeMax: 55,
      genero: "todos",
      raioKm: 30,
      boasVindas: null,
      mensagemPronta: null,
      atualizadoEm: new Date(0),
    }
  );
}

export type Molde = Awaited<ReturnType<typeof lerMolde>>;

export interface PedidoPeloMolde {
  clientId: string;
  /** Nome do carro: vira o nome do conjunto, do anúncio e o título. */
  carro: string;
  legenda: string;
  /** Fotos já na biblioteca da conta (hash). Uma = foto única; várias = carrossel. */
  hashes: string[];
  /** Ou vídeo (já subido pra conta) com a capa. */
  video?: { videoId: string; capaHash?: string | null } | null;
  /** Cidade deste carro (vazio = a padrão da loja). */
  cidade?: { chave: string; nome: string } | null;
  raioKm?: number | null;
  /** Campanha onde entra o conjunto novo (vazio = a campanha "Legacy — Carros" da loja). */
  campanhaId?: string | null;
  /** Conjunto que JÁ existe: o anúncio entra nele e nenhum conjunto é criado (a cidade é a do conjunto). */
  adsetId?: string | null;
  pedidoPor: string | null;
  quemId: string | null;
}

export type ResultadoPeloMolde =
  | { ok: true; adId: string; adsetId: string; link: string; avisos: string[] }
  | { ok: false; erro: string };

/** A campanha da loja onde os carros entram: a guardada, ou cria uma (pausada) no primeiro anúncio. */
async function campanhaDaLoja(clientId: string, contaMeta: string, molde: Molde): Promise<{ ok: true; id: string; criada: boolean } | { ok: false; erro: string }> {
  const cfg = await prisma.anuncioDaLoja.findUnique({ where: { clientId }, select: { campanhaId: true } });
  if (cfg?.campanhaId) return { ok: true, id: cfg.campanhaId, criada: false };
  const objetivo: Objetivo = molde.objetivo === "engajamento" ? "engajamento" : "leads";
  const r = await escreverNaGraph<{ id?: string }>(`${contaMeta}/campaigns`, camposDaCampanha({ nome: "Legacy — Carros", orcamento: { onde: "conjunto", centavosPorDia: molde.orcamentoCents }, objetivo }));
  if (!r.ok || !r.dados.id) return { ok: false, erro: `A Meta não criou a campanha da loja: ${r.ok ? "sem id" : r.erro}` };
  await prisma.anuncioDaLoja.update({ where: { clientId }, data: { campanhaId: r.dados.id } });
  return { ok: true, id: r.dados.id, criada: true };
}

export async function criarPeloMolde(p: PedidoPeloMolde): Promise<ResultadoPeloMolde> {
  if (!escritaLiberada()) return { ok: false, erro: "O acesso de escrita na Meta ainda não está configurado no sistema." };
  const carro = p.carro.trim().slice(0, 150);
  const legenda = p.legenda.trim();
  if (carro.length < 2) return { ok: false, erro: "Falta o nome do carro." };
  if (legenda.length < 10) return { ok: false, erro: "A legenda está vazia." };
  if (p.hashes.length === 0 && !p.video?.videoId) return { ok: false, erro: "Falta a foto ou o vídeo." };

  const cfg = await prisma.anuncioDaLoja.findUnique({ where: { clientId: p.clientId } });
  if (!cfg) return { ok: false, erro: "Esta loja ainda não foi configurada (conta, página e cidade). Configure no passo 1." };
  const conta = await prisma.metaAdAccount.findFirst({ where: { id: cfg.contaId, clientId: p.clientId, active: true }, select: { metaAccountId: true } });
  if (!conta) return { ok: false, erro: "A conta de anúncio configurada não é mais desta loja. Configure de novo." };
  const molde = await lerMolde();
  const avisos: string[] = [];
  let adsetId: string;
  if (p.adsetId) {
    // Conjunto que já existe: só confere que é da conta da loja.
    const existe = await prisma.metaAdset.findFirst({ where: { adsetId: p.adsetId, adAccountId: cfg.contaId }, select: { adsetId: true } });
    if (!existe) return { ok: false, erro: "Esse conjunto não é da conta desta loja." };
    adsetId = p.adsetId;
  } else {
  const cidade = p.cidade ?? (cfg.cidadeChave && cfg.cidadeNome ? { chave: cfg.cidadeChave, nome: cfg.cidadeNome } : null);
  if (!cidade) return { ok: false, erro: "Escolha a cidade do anúncio." };
  const raio = RAIOS.includes(Number(p.raioKm)) ? Number(p.raioKm) : cfg.raioKm ?? molde.raioKm;

  let camp: { ok: true; id: string; criada: boolean } | { ok: false; erro: string };
  if (p.campanhaId) {
    const existe = await prisma.metaCampaign.findFirst({ where: { campaignId: p.campanhaId, adAccountId: cfg.contaId }, select: { campaignId: true } });
    camp = existe ? { ok: true, id: p.campanhaId, criada: false } : { ok: false, erro: "Essa campanha não é da conta desta loja." };
  } else camp = await campanhaDaLoja(p.clientId, conta.metaAccountId, molde);
  if (!camp.ok) return camp;
  if (camp.criada) avisos.push("Criei a campanha \"Legacy — Carros\" desta loja (pausada): os próximos carros entram nela.");

  // 1. O conjunto do carro: público do molde + a cidade.
  const publico: EdicaoDoPublico = {
    idadeMin: molde.idadeMin,
    idadeMax: molde.idadeMax,
    genero: molde.genero as GeneroDoPublico,
    locais: [{ tipo: "cidade", chave: cidade.chave, nome: cidade.nome, detalhe: "Cidade", raioKm: raio }],
  };
  const criarConjunto = (meta: string) =>
    escreverNaGraph<{ id?: string }>(
      `${conta.metaAccountId}/adsets`,
      camposDoConjunto({ nome: carro, campanhaId: camp.id, paginaId: cfg.paginaId, publico, orcamento: { onde: "conjunto", centavosPorDia: molde.orcamentoCents }, meta, whatsapp: cfg.whatsapp }),
    );
  let conj = await criarConjunto("CONVERSATIONS");
  if (!conj.ok && molde.objetivo === "leads" && /optimization_goal|otimiza/i.test(conj.erro)) conj = await criarConjunto("LEAD_GENERATION");
  if (!conj.ok && /campaign|campanha|does not exist|deleted/i.test(conj.erro)) {
    // A campanha guardada sumiu (apagada no Gerenciador): esquece e cria outra uma vez.
    await prisma.anuncioDaLoja.update({ where: { clientId: p.clientId }, data: { campanhaId: null } });
    const nova = await campanhaDaLoja(p.clientId, conta.metaAccountId, molde);
    if (nova.ok) conj = await escreverNaGraph<{ id?: string }>(`${conta.metaAccountId}/adsets`, camposDoConjunto({ nome: carro, campanhaId: nova.id, paginaId: cfg.paginaId, publico, orcamento: { onde: "conjunto", centavosPorDia: molde.orcamentoCents }, whatsapp: cfg.whatsapp }));
  }
  if (!conj.ok || !conj.dados.id) return { ok: false, erro: `A Meta não criou o conjunto: ${conj.ok ? "sem id" : conj.erro}` };
  adsetId = conj.dados.id;
  }

  // 2. O criativo (foto/carrossel ou vídeo) com a conversa do WhatsApp; sem ela se a Meta recusar.
  const conversa = modeloDeConversa(molde.boasVindas ?? "", mensagemProntaDoCarro(molde.mensagemPronta ?? "", carro));
  let spec: (c: boolean) => Record<string, unknown>;
  if (p.video?.videoId) {
    const v = await esperarVideo(p.video.videoId, p.video.capaHash ? 20_000 : 60_000);
    if (v.erro) return { ok: false, erro: `${v.erro} ${p.adsetId ? "" : `(o conjunto "${carro}" ficou criado, pausado — apague no Gerenciador ou tente de novo)`}` };
    const capa = { hash: p.video.capaHash ?? null, url: p.video.capaHash ? null : v.capa };
    spec = (c) => specDeVideo({ paginaId: cfg.paginaId, videoId: p.video!.videoId, capa, legenda, titulo: carro, botao: BOTAO_DO_WHATSAPP, conversa: c ? conversa : null });
  } else {
    spec = (c) => specDoCriativo({ paginaId: cfg.paginaId, legenda, titulo: carro, hashes: p.hashes, conversa: c ? conversa : null });
  }
  let criativo = await criarCriativo(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, spec(true));
  if (!criativo.ok) {
    criativo = await criarCriativo(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, spec(false));
    if (criativo.ok) avisos.push("A Meta não aceitou a mensagem pronta do WhatsApp: ponha no Gerenciador.");
  }
  if (!criativo.ok) return { ok: false, erro: `Criativo: ${criativo.erro} ${p.adsetId ? "" : `(o conjunto "${carro}" ficou criado, pausado e vazio)`}` };

  // 3. O anúncio, pausado.
  const ad = await escreverNaGraph<{ id?: string }>(`${conta.metaAccountId}/ads`, {
    name: carro.slice(0, 200),
    adset_id: adsetId,
    creative: JSON.stringify({ creative_id: criativo.id }),
    status: "PAUSED",
  });
  if (!ad.ok || !ad.dados.id) return { ok: false, erro: `Anúncio: ${ad.ok ? "sem id" : ad.erro} ${p.adsetId ? "" : `(o conjunto "${carro}" ficou criado, pausado e vazio)`}` };

  await prisma.metaAcao.create({
    data: {
      clientId: p.clientId,
      quemId: p.quemId,
      tipo: "criacao",
      nivel: "anuncio",
      objetoId: ad.dados.id,
      nome: carro,
      statusPedido: "PAUSED",
      ok: true,
      origem: p.quemId ? "sistema" : "whatsapp",
      pedidoPor: p.pedidoPor,
    },
  }).catch(() => null);

  return { ok: true, adId: ad.dados.id, adsetId, link: linkDoGerenciador(conta.metaAccountId, ad.dados.id), avisos };
}
