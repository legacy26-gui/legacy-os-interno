import "server-only";

import { prisma } from "@/lib/prisma";
import { escreverNaGraph, escritaLiberada, lerComTokenDeEscrita } from "./escrever-na-graph";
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
import { nomeDeConjunto } from "./nomes-padrao";
export { nomeDeCampanha, nomeDeConjunto } from "./nomes-padrao";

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
      raioKm: 80,
      boasVindas: null,
      mensagemPronta: null,
      atualizadoEm: new Date(0),
    }
  );
}

export type Molde = Awaited<ReturnType<typeof lerMolde>>;

export interface PedidoPeloMolde {
  clientId: string;
  /** Nome do carro: vira o nome do anúncio (e do conjunto, se não vier outro). */
  carro: string;
  /** O título do anúncio. Vazio = a 1ª linha da legenda (o nome do carro que a IA escreve), ou o nome do carro. */
  titulo?: string | null;
  legenda: string;
  /** Fotos já na biblioteca da conta (hash). Uma = foto única; várias = carrossel. */
  hashes: string[];
  /** Ou vídeo (já subido pra conta) com a capa. */
  video?: { videoId: string; capaHash?: string | null } | null;
  /** Onde mostrar (vazio = o padrão da loja). A chave é a da Meta pra cidade; "regiao:KEY" pra estado; "pais:BR" pro país. */
  cidade?: { chave: string; nome: string } | null;
  /** Campanha NOVA, criada aqui mesmo (pausada), em vez de usar uma que existe. */
  campanhaNova?: { nome: string; objetivo: "leads" | "engajamento"; /** Orçamento na CAMPANHA (CBO), em centavos por dia. Vazio = no conjunto. */ orcamentoCampanhaCents?: number | null } | null;
  raioKm?: number | null;
  /** Campanha onde entra o conjunto novo (vazio = a campanha "Legacy — Carros" da loja). */
  campanhaId?: string | null;
  /** Conjunto que JÁ existe: o anúncio entra nele e nenhum conjunto é criado (a cidade é a do conjunto). */
  adsetId?: string | null;
  /** Conjunto novo: o que mudar do molde só neste carro (verba, idade, gênero). */
  ajustes?: { orcamentoCents?: number | null; idadeMin?: number | null; idadeMax?: number | null; genero?: string | null; nomeConjunto?: string | null } | null;
  /** Duas artes do mesmo carro: a quadrada (1:1) vai no feed, a em pé (9:16) nos stories e reels. */
  posicionamento?: { feed: string; stories: string } | null;
  pedidoPor: string | null;
  quemId: string | null;
}

export type ResultadoPeloMolde =
  | { ok: true; adId: string; adsetId: string; link: string; avisos: string[]; campanhaCriada: { id: string; nome: string } | null }
  | { ok: false; erro: string; adsetCriado?: string | null };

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
  if (p.hashes.length === 0 && !p.video?.videoId && !p.posicionamento) return { ok: false, erro: "Falta a foto ou o vídeo." };

  const cfg = await prisma.anuncioDaLoja.findUnique({ where: { clientId: p.clientId } });
  if (!cfg) return { ok: false, erro: "Esta loja ainda não foi configurada (conta, página e cidade). Configure no passo 1." };
  const conta = await prisma.metaAdAccount.findFirst({ where: { id: cfg.contaId, clientId: p.clientId, active: true }, select: { metaAccountId: true } });
  if (!conta) return { ok: false, erro: "A conta de anúncio configurada não é mais desta loja. Configure de novo." };
  const molde = await lerMolde();
  const avisos: string[] = [];
  let adsetId: string;
  let campanhaCriada: { id: string; nome: string } | null = null;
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
  const cboNova = Number(p.campanhaNova?.orcamentoCampanhaCents) >= 600 ? Math.round(Number(p.campanhaNova!.orcamentoCampanhaCents)) : null;
  // Orçamento na campanha (CBO): o conjunto não pode ter verba própria, senão a Meta recusa.
  let campanhaComOrcamento = !!cboNova;
  if (p.campanhaNova?.nome?.trim()) {
    const obj: Objetivo = p.campanhaNova.objetivo === "engajamento" ? "engajamento" : "leads";
    const r = await escreverNaGraph<{ id?: string }>(`${conta.metaAccountId}/campaigns`, camposDaCampanha({ nome: p.campanhaNova.nome.trim(), orcamento: cboNova ? { onde: "campanha", centavosPorDia: cboNova } : { onde: "conjunto", centavosPorDia: molde.orcamentoCents }, objetivo: obj }));
    camp = r.ok && r.dados.id ? { ok: true, id: r.dados.id, criada: false } : { ok: false, erro: `A Meta não criou a campanha: ${r.ok ? "sem id" : r.erro}` };
    if (camp.ok) {
      avisos.push(`Campanha "${p.campanhaNova.nome.trim()}" criada (pausada).`);
      campanhaCriada = { id: camp.id, nome: p.campanhaNova.nome.trim() };
      // Entra no cadastro já: o próximo carro do lote (ou "Próximo carro") vai pra ela antes da próxima leitura da Meta.
      await prisma.metaCampaign.upsert({
        where: { adAccountId_campaignId: { adAccountId: cfg.contaId, campaignId: camp.id } },
        create: { adAccountId: cfg.contaId, campaignId: camp.id, name: p.campanhaNova.nome.trim(), status: "PAUSED", effectiveStatus: "PAUSED", dailyBudgetCents: cboNova },
        update: { name: p.campanhaNova.nome.trim(), dailyBudgetCents: cboNova },
      }).catch(() => null);
    }
  } else if (p.campanhaId) {
    const existe = await prisma.metaCampaign.findFirst({ where: { campaignId: p.campanhaId, adAccountId: cfg.contaId }, select: { campaignId: true } });
    camp = existe ? { ok: true, id: p.campanhaId, criada: false } : { ok: false, erro: "Essa campanha não é da conta desta loja." };
    const orc = await prisma.metaCampaign.findFirst({ where: { campaignId: p.campanhaId, adAccountId: cfg.contaId }, select: { dailyBudgetCents: true, lifetimeBudgetCents: true } });
    const nomeCamp = (await prisma.metaCampaign.findFirst({ where: { campaignId: p.campanhaId, adAccountId: cfg.contaId }, select: { name: true } }))?.name ?? "";
    campanhaComOrcamento = !!(orc?.dailyBudgetCents || orc?.lifetimeBudgetCents) || /\bCBO\b/i.test(nomeCamp);
  } else camp = await campanhaDaLoja(p.clientId, conta.metaAccountId, molde);
  if (!camp.ok) return camp;
  if (camp.criada) avisos.push("Criei a campanha \"Legacy — Carros\" desta loja (pausada): os próximos carros entram nela.");

  // 1. O conjunto do carro: público do molde (com o que a pessoa mudou só neste carro) + a cidade.
  const aj = p.ajustes ?? {};
  const idadeMin = Number(aj.idadeMin) >= 18 && Number(aj.idadeMin) <= 64 ? Number(aj.idadeMin) : molde.idadeMin;
  const idadeMax = Number(aj.idadeMax) > idadeMin && Number(aj.idadeMax) <= 65 ? Number(aj.idadeMax) : Math.max(molde.idadeMax, idadeMin + 1);
  const orcCents = Number(aj.orcamentoCents) >= 600 && Number(aj.orcamentoCents) <= 100_000 ? Math.round(Number(aj.orcamentoCents)) : molde.orcamentoCents;
  const genero = (["todos", "homens", "mulheres"].includes(String(aj.genero)) ? aj.genero : molde.genero) as GeneroDoPublico;
  // Padrão da casa: "[Conj] [Carro ou categoria]".
  const nomeDoConjunto = (aj.nomeConjunto ?? "").trim().slice(0, 200) || nomeDeConjunto(carro);
  const publico: EdicaoDoPublico = {
    idadeMin,
    idadeMax,
    genero,
    locais: [localDaChave(cidade, raio)],
  };
  // Campanha que JÁ existe: o conjunto novo é a DUPLICAÇÃO de um conjunto dela que já roda (mesmo WhatsApp Business,
  // otimização, público), só com o nome e a cidade novos. Do zero só quando a campanha é nova (ou não tem conjunto).
  const dup = p.campanhaId && !p.campanhaNova?.nome ? await duplicarDaCampanha({ clientId: p.clientId, contaId: cfg.contaId, campanhaId: camp.id, nome: nomeDoConjunto, local: localDaChave(cidade, raio), quemId: p.quemId, pedidoPor: p.pedidoPor }) : null;
  if (dup && !dup.ok) return { ok: false, erro: dup.erro };
  if (dup?.ok) {
    adsetId = dup.id;
    avisos.push(...dup.avisos);
  } else {
    const wFixo = cfg.whatsapp ?? (await whatsappFixo(p.clientId));
    const criarConjunto = (meta: string) =>
      escreverNaGraph<{ id?: string }>(
        `${conta.metaAccountId}/adsets`,
        camposDoConjunto({ nome: nomeDoConjunto, campanhaId: camp.id, paginaId: cfg.paginaId, publico, orcamento: campanhaComOrcamento ? { onde: "campanha", centavosPorDia: 0 } : { onde: "conjunto", centavosPorDia: orcCents }, meta, whatsapp: wFixo }),
      );
    let conj = await criarConjunto("CONVERSATIONS");
    if (!conj.ok && !campanhaComOrcamento && /budget|orçamento|orcamento/i.test(conj.erro)) {
      campanhaComOrcamento = true;
      conj = await criarConjunto("CONVERSATIONS");
    }
    if (!conj.ok && molde.objetivo === "leads" && /optimization_goal|otimiza/i.test(conj.erro)) conj = await criarConjunto("LEAD_GENERATION");
    if (!conj.ok && /campaign|campanha|does not exist|deleted/i.test(conj.erro)) {
      // A campanha guardada sumiu (apagada no Gerenciador): esquece e cria outra uma vez.
      await prisma.anuncioDaLoja.update({ where: { clientId: p.clientId }, data: { campanhaId: null } });
      const nova = await campanhaDaLoja(p.clientId, conta.metaAccountId, molde);
      if (nova.ok) conj = await escreverNaGraph<{ id?: string }>(`${conta.metaAccountId}/adsets`, camposDoConjunto({ nome: nomeDoConjunto, campanhaId: nova.id, paginaId: cfg.paginaId, publico, orcamento: campanhaComOrcamento ? { onde: "campanha", centavosPorDia: 0 } : { onde: "conjunto", centavosPorDia: orcCents }, whatsapp: wFixo }));
    }
    if (!conj.ok || !conj.dados.id) return { ok: false, erro: `A Meta não criou o conjunto: ${conj.ok ? "sem id" : conj.erro}` };
    adsetId = conj.dados.id;
    // Entra no cadastro já: o próximo carro do MESMO conjunto (lote) vai pra ele antes da próxima leitura da Meta.
    await prisma.metaAdset.upsert({
      where: { adAccountId_adsetId: { adAccountId: cfg.contaId, adsetId } },
      create: { adAccountId: cfg.contaId, adsetId, campaignId: camp.ok ? camp.id : null, name: nomeDoConjunto, status: "PAUSED", effectiveStatus: "PAUSED", dailyBudgetCents: campanhaComOrcamento ? null : orcCents },
      update: {},
    }).catch(() => null);
  }
  }

  // 2. O criativo (foto/carrossel ou vídeo) com a conversa do WhatsApp; sem ela se a Meta recusar.
  // A conta do Instagram da página: sem ela a Meta recusa o anúncio nos posicionamentos do Instagram
  // ("Selecione uma conta do Instagram ou uma Página do Facebook para representar sua empresa no Instagram").
  const instagramId = await instagramDaPagina(cfg.paginaId, conta.metaAccountId);
  // O título é o CARRO (não o nome do conjunto): o que a pessoa escreveu, ou a 1ª linha da legenda ("🚗 POLO 1.0 TSi 2024").
  const titulo = (p.titulo ?? "").trim() || tituloDaLegenda(legenda) || carro;
  const conversa = modeloDeConversa(molde.boasVindas ?? "", mensagemProntaDoCarro(molde.mensagemPronta ?? "", titulo));
  let spec: (c: boolean) => Record<string, unknown>;
  if (p.video?.videoId) {
    const v = await esperarVideo(p.video.videoId, p.video.capaHash ? 20_000 : 60_000);
    if (v.erro) return { ok: false, erro: `${v.erro} ${p.adsetId ? "" : `(o conjunto ficou criado, pausado: tentando de novo, o anúncio entra nele)`}`, adsetCriado: p.adsetId ? null : adsetId };
    const capa = { hash: p.video.capaHash ?? null, url: p.video.capaHash ? null : v.capa };
    spec = (c) => specDeVideo({ paginaId: cfg.paginaId, instagramId, videoId: p.video!.videoId, capa, legenda, titulo, botao: BOTAO_DO_WHATSAPP, conversa: c ? conversa : null });
  } else if (p.posicionamento) {
    const pos = p.posicionamento;
    spec = (c) => specDoCriativo({ paginaId: cfg.paginaId, instagramId, legenda, titulo, hashes: [pos.feed], conversa: c ? conversa : null });
  } else {
    spec = (c) => specDoCriativo({ paginaId: cfg.paginaId, instagramId, legenda, titulo, hashes: p.hashes, conversa: c ? conversa : null });
  }
  let criativo: { ok: true; id: string } | { ok: false; erro: string } = { ok: false, erro: "" };
  if (p.posicionamento) {
    // Feed 1:1 + Stories 9:16 no MESMO anúncio: personalização por posicionamento (asset_feed_spec com regras).
    criativo = await criarCriativoPorPosicionamento(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, {
      paginaId: cfg.paginaId, instagramId, legenda, titulo, feed: p.posicionamento.feed, stories: p.posicionamento.stories, conversa,
    });
    if (!criativo.ok) {
      // Sem a mensagem de boas-vindas (se foi ela a recusada), antes de desistir das duas artes.
      const sem = await criarCriativoPorPosicionamento(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, {
        paginaId: cfg.paginaId, instagramId, legenda, titulo, feed: p.posicionamento.feed, stories: p.posicionamento.stories,
      });
      if (sem.ok) avisos.push(`A Meta não aceitou a mensagem de boas-vindas do WhatsApp (${criativo.erro.slice(0, 120)}): ponha no Gerenciador.`);
      criativo = sem.ok ? sem : criativo;
    }
    if (!criativo.ok) avisos.push(`A Meta não aceitou as duas artes separadas por posicionamento (${criativo.erro.slice(0, 140)}): subi só a arte do feed — troque a dos stories no Gerenciador.`);
  }
  if (!criativo.ok) criativo = await criarCriativo(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, spec(true));
  if (!criativo.ok) {
    const motivo = criativo.erro;
    criativo = await criarCriativo(conta.metaAccountId, `${carro} — ${new Date().toISOString().slice(0, 10)}`, spec(false));
    // O motivo da Meta vai junto: sem ele não dá pra saber por que a boas-vindas não entrou.
    if (criativo.ok) avisos.push(`A Meta não aceitou a mensagem de boas-vindas do WhatsApp (${motivo.slice(0, 160)}): ponha no Gerenciador.`);
  }
  if (!criativo.ok) return { ok: false, erro: `Criativo: ${criativo.erro} ${p.adsetId ? "" : `(o conjunto ficou criado, pausado: tentando de novo, o anúncio entra nele)`}`, adsetCriado: p.adsetId ? null : adsetId };

  // 3. O anúncio, pausado.
  const ad = await escreverNaGraph<{ id?: string }>(`${conta.metaAccountId}/ads`, {
    name: carro.slice(0, 200),
    adset_id: adsetId,
    creative: JSON.stringify({ creative_id: criativo.id }),
    status: "PAUSED",
  });
  if (!ad.ok || !ad.dados.id) return { ok: false, erro: `Anúncio: ${ad.ok ? "sem id" : ad.erro} ${p.adsetId ? "" : `(o conjunto ficou criado, pausado: tentando de novo, o anúncio entra nele)`}`, adsetCriado: p.adsetId ? null : adsetId };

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

  return { ok: true, adId: ad.dados.id, adsetId, link: linkDoGerenciador(conta.metaAccountId, ad.dados.id), avisos, campanhaCriada };
}

/**
 * Um criativo com DUAS imagens: a quadrada nos posicionamentos de feed e a em pé (9:16) nos de stories/reels. É o "Personalizar
 * a mídia por posicionamento" do Gerenciador, feito pela API com asset_feed_spec + asset_customization_rules.
 * ⚠️ Testado só contra uma Meta falsa: se a Meta recusar, quem chama cai pro anúncio só com a arte do feed e avisa.
 */
export async function criarCriativoPorPosicionamento(
  contaMeta: string,
  nome: string,
  p: { paginaId: string; instagramId?: string | null; legenda: string; titulo: string; feed: string; stories: string; conversa?: string | null },
): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  const LINK = "https://api.whatsapp.com/send";
  const asset = {
    images: [
      { hash: p.feed, adlabels: [{ name: "legacy_feed" }] },
      { hash: p.stories, adlabels: [{ name: "legacy_stories" }] },
    ],
    bodies: [{ text: p.legenda }],
    titles: [{ text: p.titulo.slice(0, 255) }],
    link_urls: [{ website_url: LINK }],
    call_to_action_types: ["WHATSAPP_MESSAGE"],
    ad_formats: ["SINGLE_IMAGE"],
    optimization_type: "PLACEMENT",
    ...(p.conversa ? { additional_data: { page_welcome_message: p.conversa } } : {}),
    asset_customization_rules: [
      {
        customization_spec: {
          publisher_platforms: ["facebook", "instagram"],
          facebook_positions: ["feed", "marketplace", "video_feeds", "search"],
          instagram_positions: ["stream", "explore", "explore_home", "profile_feed"],
        },
        image_label: { name: "legacy_feed" },
        priority: 1,
      },
      {
        customization_spec: {
          publisher_platforms: ["facebook", "instagram", "messenger"],
          facebook_positions: ["story", "facebook_reels"],
          instagram_positions: ["story", "reels"],
          messenger_positions: ["story"],
        },
        image_label: { name: "legacy_stories" },
        priority: 2,
      },
    ],
  };
  const r = await escreverNaGraph<{ id?: string }>(`${contaMeta}/adcreatives`, {
    name: nome.slice(0, 200),
    object_story_spec: JSON.stringify({ page_id: p.paginaId, ...(p.instagramId ? { instagram_user_id: p.instagramId } : {}) }),
    asset_feed_spec: JSON.stringify(asset),
    contextual_multi_ads: JSON.stringify({ enroll_status: "OPT_OUT" }),
  });
  return r.ok && r.dados.id ? { ok: true, id: r.dados.id } : { ok: false, erro: r.ok ? "a Meta não devolveu o id" : r.erro };
}

/** "regiao:KEY" → estado; "pais:BR" → país; o resto é cidade (com raio). */
export function localDaChave(l: { chave: string; nome: string }, raio: number) {
  if (l.chave.startsWith("regiao:")) return { tipo: "regiao" as const, chave: l.chave.slice(7), nome: l.nome, detalhe: "Estado", raioKm: null };
  if (l.chave.startsWith("pais:")) return { tipo: "pais" as const, chave: l.chave.slice(5), nome: l.nome, detalhe: "País", raioKm: null };
  return { tipo: "cidade" as const, chave: l.chave, nome: l.nome, detalhe: "Cidade", raioKm: raio };
}

/**
 * A conta do Instagram que representa a página: a ligada à página (instagram_business_account), ou a que a conta de anúncio
 * enxerga. null = não achou (o anúncio sai só com a página, e a Meta pode recusar os posicionamentos do Instagram).
 */
export async function instagramDaPagina(paginaId: string, contaMeta: string): Promise<string | null> {
  const pag = await lerComTokenDeEscrita<{ instagram_business_account?: { id?: string }; connected_instagram_account?: { id?: string } }>(paginaId, {
    fields: "instagram_business_account,connected_instagram_account",
  });
  if (pag.ok) {
    const id = pag.dados.instagram_business_account?.id ?? pag.dados.connected_instagram_account?.id;
    if (id) return id;
  }
  for (const rota of ["instagram_accounts", "connected_instagram_accounts"]) {
    const r = await lerComTokenDeEscrita<{ data?: { id?: string }[] }>(`${contaMeta}/${rota}`, { fields: "id", limit: "5" });
    const id = r.ok ? r.dados.data?.[0]?.id : null;
    if (id) return id;
  }
  return null;
}

/** A 1ª linha da legenda, sem emoji, como título ("🚗 POLO 1.0 TSi 2024" → "POLO 1.0 TSi 2024"). Vazio se não parecer título. */
export function tituloDaLegenda(legenda: string): string {
  const linha = legenda.split("\n").map((l) => l.replace(/[^\p{L}\p{N} .,/+\-()%$]/gu, "").replace(/\s+/g, " ").trim()).find((l) => l.length >= 3) ?? "";
  return linha.length <= 60 ? linha : "";
}


// ─────────────── As 3 telas (Campanha → Conjuntos → Anúncios), uma coisa de cada vez ───────────────

async function contaDaLoja(clientId: string) {
  const cfg = await prisma.anuncioDaLoja.findUnique({ where: { clientId } });
  if (!cfg) return { ok: false as const, erro: "Esta loja ainda não foi configurada (conta e página)." };
  const conta = await prisma.metaAdAccount.findFirst({ where: { id: cfg.contaId, clientId, active: true }, select: { metaAccountId: true } });
  if (!conta) return { ok: false as const, erro: "A conta de anúncio configurada não é mais desta loja." };
  return { ok: true as const, cfg, contaMeta: conta.metaAccountId };
}

/** Só a campanha (pausada). Orçamento na campanha (CBO) ou nos conjuntos (ABO). */
export async function criarSoCampanha(clientId: string, c: { nome: string; objetivo: Objetivo; cboCents: number | null }): Promise<{ ok: true; id: string } | { ok: false; erro: string }> {
  if (!escritaLiberada()) return { ok: false, erro: "O acesso de escrita na Meta ainda não está configurado no sistema." };
  const l = await contaDaLoja(clientId);
  if (!l.ok) return l;
  const nome = c.nome.trim().slice(0, 200);
  if (nome.length < 2) return { ok: false, erro: "Dê um nome pra campanha." };
  const cbo = c.cboCents && c.cboCents >= 600 ? Math.round(c.cboCents) : null;
  const molde = await lerMolde();
  const r = await escreverNaGraph<{ id?: string }>(`${l.contaMeta}/campaigns`, camposDaCampanha({ nome, objetivo: c.objetivo, orcamento: cbo ? { onde: "campanha", centavosPorDia: cbo } : { onde: "conjunto", centavosPorDia: molde.orcamentoCents } }));
  if (!r.ok || !r.dados.id) return { ok: false, erro: `A Meta não criou a campanha: ${r.ok ? "sem id" : r.erro}` };
  await prisma.metaCampaign.upsert({
    where: { adAccountId_campaignId: { adAccountId: l.cfg.contaId, campaignId: r.dados.id } },
    create: { adAccountId: l.cfg.contaId, campaignId: r.dados.id, name: nome, status: "PAUSED", effectiveStatus: "PAUSED", dailyBudgetCents: cbo },
    update: { name: nome, dailyBudgetCents: cbo },
  }).catch(() => null);
  return { ok: true, id: r.dados.id };
}

/** Só o conjunto (pausado), sem anúncio: verba, idade, gênero e onde mostrar. */
export async function criarSoConjunto(
  clientId: string,
  c: { campanhaId: string; nome: string; orcamentoCents: number | null; idadeMin: number; idadeMax: number; genero: GeneroDoPublico; cidade: { chave: string; nome: string }; raioKm: number },
): Promise<{ ok: true; id: string; avisos?: string[] } | { ok: false; erro: string }> {
  if (!escritaLiberada()) return { ok: false, erro: "O acesso de escrita na Meta ainda não está configurado no sistema." };
  const l = await contaDaLoja(clientId);
  if (!l.ok) return l;
  const camp = await prisma.metaCampaign.findFirst({ where: { campaignId: c.campanhaId, adAccountId: l.cfg.contaId }, select: { dailyBudgetCents: true, lifetimeBudgetCents: true } });
  if (!camp) return { ok: false, erro: "Essa campanha não é da conta desta loja." };
  let cbo = !!(camp.dailyBudgetCents || camp.lifetimeBudgetCents);
  const molde = await lerMolde();
  const nome = c.nome.trim().slice(0, 200);
  if (nome.length < 2) return { ok: false, erro: "Dê um nome pro conjunto." };
  const orc = Number(c.orcamentoCents) >= 600 && Number(c.orcamentoCents) <= 100_000 ? Math.round(Number(c.orcamentoCents)) : molde.orcamentoCents;
  const idadeMin = c.idadeMin >= 18 && c.idadeMin <= 64 ? c.idadeMin : molde.idadeMin;
  const idadeMax = c.idadeMax > idadeMin && c.idadeMax <= 65 ? c.idadeMax : Math.max(molde.idadeMax, idadeMin + 1);
  const raio = RAIOS.includes(Number(c.raioKm)) ? Number(c.raioKm) : molde.raioKm;
  const publico: EdicaoDoPublico = { idadeMin, idadeMax, genero: c.genero, locais: [localDaChave(c.cidade, raio)] };
  // Campanha com conjuntos: o novo é DUPLICADO de um que já roda (mesmo WhatsApp Business/otimização), com o nome, a
  // cidade, a idade, o gênero e a verba escolhidos aqui. Do zero só se a campanha ainda não tem conjunto (campanha nova).
  const dup = await duplicarDaCampanha({ clientId, contaId: l.cfg.contaId, campanhaId: c.campanhaId, nome, local: localDaChave(c.cidade, raio), publico: { idadeMin, idadeMax, genero: c.genero }, orcamentoCents: cbo ? null : orc, quemId: null, pedidoPor: null });
  if (dup) return dup.ok ? { ok: true, id: dup.id, avisos: dup.avisos } : dup;
  const wFixo = l.cfg.whatsapp ?? (await whatsappFixo(clientId));
  const criar = (meta: string) =>
    escreverNaGraph<{ id?: string }>(`${l.contaMeta}/adsets`, camposDoConjunto({ nome, campanhaId: c.campanhaId, paginaId: l.cfg.paginaId, publico, orcamento: cbo ? { onde: "campanha", centavosPorDia: 0 } : { onde: "conjunto", centavosPorDia: orc }, meta, whatsapp: wFixo }));
  let r = await criar("CONVERSATIONS");
  if (!r.ok && !cbo && /budget|orçamento|orcamento/i.test(r.erro)) { cbo = true; r = await criar("CONVERSATIONS"); }
  if (!r.ok && /optimization_goal|otimiza/i.test(r.erro)) r = await criar("LEAD_GENERATION");
  if (!r.ok || !r.dados.id) return { ok: false, erro: `A Meta não criou o conjunto: ${r.ok ? "sem id" : r.erro}` };
  await prisma.metaAdset.upsert({
    where: { adAccountId_adsetId: { adAccountId: l.cfg.contaId, adsetId: r.dados.id } },
    create: { adAccountId: l.cfg.contaId, adsetId: r.dados.id, campaignId: c.campanhaId, name: nome, status: "PAUSED", effectiveStatus: "PAUSED", dailyBudgetCents: cbo ? null : orc },
    update: {},
  }).catch(() => null);
  return { ok: true, id: r.dados.id };
}


/**
 * Conjunto novo numa campanha que já existe = DUPLICAR um conjunto dela (o ativo primeiro) e trocar nome + localização.
 * null = a campanha não tem conjunto pra servir de base (aí o chamador cria do zero).
 */
export async function duplicarDaCampanha(p: {
  clientId: string; contaId: string; campanhaId: string; nome: string;
  local: ReturnType<typeof localDaChave> | null;
  publico?: { idadeMin: number; idadeMax: number; genero: GeneroDoPublico } | null;
  orcamentoCents?: number | null;
  quemId: string | null; pedidoPor: string | null;
}): Promise<{ ok: true; id: string; avisos: string[] } | { ok: false; erro: string } | null> {
  // Candidatos: os conjuntos desta campanha (ativos primeiro); depois os ATIVOS das outras campanhas da conta (copiados pra
  // dentro desta). A Meta às vezes recusa copiar um conjunto antigo (janela de atribuição que não vale mais) — aí tenta o próximo.
  const todos = await prisma.metaAdset.findMany({
    where: { adAccountId: p.contaId, NOT: { status: { in: ["ARCHIVED", "DELETED"] } } },
    select: { adsetId: true, name: true, status: true, campaignId: true },
    orderBy: { name: "asc" },
  });
  const daCampanha = todos.filter((a) => a.campaignId === p.campanhaId).sort((a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE"));
  if (!daCampanha.length) return null;
  const candidatos = [...daCampanha, ...todos.filter((a) => a.campaignId !== p.campanhaId && a.status === "ACTIVE")].slice(0, 5);
  const { duplicarConjunto } = await import("./rascunho-anuncio");
  let d: Awaited<ReturnType<typeof duplicarConjunto>> = { ok: false, erro: "" };
  let base = candidatos[0];
  const erros: string[] = [];
  for (const c of candidatos) {
    base = c;
    d = await duplicarConjunto({ clientId: p.clientId, adsetId: c.adsetId, baseAdId: "", nome: p.nome, orcamentoCents: p.orcamentoCents ?? null, campanhaDestinoId: c.campaignId === p.campanhaId ? null : p.campanhaId, pedidoPor: p.pedidoPor, quemId: p.quemId });
    if (d.ok) break;
    // O que decide é o motivo da 2ª tentativa (criar igual com a janela aceita), não o da cópia.
    erros.push(`${c.name}: ${(d.erro.split(/ela recusou:\s*/)[1] ?? d.erro).slice(0, 900)}`);
  }
  if (!d.ok) return { ok: false, erro: `Tentei duplicar ${candidatos.length} conjunto(s) que rodam e a Meta recusou todos. ${erros[0] ?? ""}` };
  const avisos = [`Conjunto duplicado de "${base.name}" (mesmo WhatsApp, otimização e público).`, ...d.avisos.map((a) => a.texto)];
  if (p.local || p.publico) {
    const { lerPublico } = await import("./publico-puro");
    const { salvarPublicoDoConjunto } = await import("./publico-do-conjunto");
    const { buscarNaGraph } = await import("./cliente-graph");
    const atual = await buscarNaGraph<{ targeting?: unknown }>(d.adsetId, { fields: "targeting" });
    if (atual.ok && atual.dados.targeting) {
      const pub = lerPublico(atual.dados.targeting);
      const r = await salvarPublicoDoConjunto({
        clientId: p.clientId, quemId: p.quemId, adsetId: d.adsetId,
        edicao: { idadeMin: p.publico?.idadeMin ?? pub.idadeMin, idadeMax: p.publico?.idadeMax ?? pub.idadeMax, genero: p.publico?.genero ?? pub.genero, locais: p.local ? [p.local] : pub.locais },
      });
      if (!r.ok) avisos.push(`Não consegui trocar a cidade/público do conjunto novo (${r.erro.slice(0, 140)}): ficou igual ao "${base.name}" — ajuste no Gerenciador.`);
    } else avisos.push(`Não consegui ler o público do conjunto novo pra trocar a cidade: ficou igual ao "${base.name}".`);
  }
  return { ok: true, id: d.adsetId, avisos };
}

async function whatsappFixo(clientId: string) {
  const { whatsappFixoDaLoja } = await import("./rascunho-anuncio");
  return whatsappFixoDaLoja(clientId);
}
