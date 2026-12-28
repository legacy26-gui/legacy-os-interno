"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { canAccessModule } from "@/lib/permissions";
import { criarSessaoDaLoja, exigirLojista, sairDaLoja } from "@/lib/loja/sessao";
import { IDS_DOS_DESTINOS } from "@/lib/loja/destinos";
import { pedirAAquila, vemDaAquila, type AjustesDaAquila } from "@/lib/loja/aquila";

// ── Lojista ──────────────────────────────────────────────────────────────────

export async function entrarNaLoja(_: unknown, form: FormData): Promise<{ erro?: string } | undefined> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const senha = String(form.get("senha") ?? "");
  const l = email ? await prisma.lojista.findUnique({ where: { email } }) : null;
  // Mesma resposta pra e-mail inexistente e senha errada: não diz quem tem conta.
  if (!l || !l.ativo || !(await bcrypt.compare(senha, l.senhaHash))) return { erro: "E-mail ou senha incorretos." };
  await prisma.lojista.update({ where: { id: l.id }, data: { ultimoAcessoEm: new Date() } });
  await criarSessaoDaLoja(l);
  redirect(l.trocarSenha ? "/loja/senha" : "/loja");
}

export async function trocarSenhaDaLoja(_: unknown, form: FormData): Promise<{ erro?: string } | undefined> {
  const l = await exigirLojista();
  const nova = String(form.get("senha") ?? "");
  if (nova.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (nova !== String(form.get("confirma") ?? "")) return { erro: "As senhas não batem." };
  await prisma.lojista.update({ where: { id: l.id }, data: { senhaHash: await bcrypt.hash(nova, 10), trocarSenha: false } });
  redirect("/loja");
}

export async function sairDoAppDaLoja() {
  await sairDaLoja();
  redirect("/loja/entrar");
}

// ── Equipe da agência: cria e gerencia os acessos ────────────────────────────

async function podeGerenciar() {
  const u = await getCurrentUser();
  if (!canAccessModule(u.role, "clientes", u.email) && !canAccessModule(u.role, "relacionamento", u.email)) throw new Error("Sem acesso.");
  return u;
}

const senhaProvisoria = () => randomBytes(6).toString("base64url").replace(/[-_]/g, "x").slice(0, 10);

/** Cria o acesso e devolve a senha provisória UMA vez (no primeiro login a pessoa troca). */
export async function criarAcessoDaLoja(d: { clientId: string; nome: string; email: string; whatsapp?: string; papel: "dono" | "vendedor" }): Promise<{ ok: boolean; erro?: string; senha?: string }> {
  await podeGerenciar();
  const email = String(d.email ?? "").trim().toLowerCase();
  const nome = String(d.nome ?? "").trim().slice(0, 120);
  if (nome.length < 2) return { ok: false, erro: "Escreva o nome." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, erro: "E-mail inválido." };
  if (await prisma.lojista.findUnique({ where: { email } })) return { ok: false, erro: "Esse e-mail já tem acesso." };
  const senha = senhaProvisoria();
  await prisma.lojista.create({
    data: { clientId: d.clientId, nome, email, whatsapp: String(d.whatsapp ?? "").replace(/\D/g, "") || null, papel: d.papel === "dono" ? "dono" : "vendedor", senhaHash: await bcrypt.hash(senha, 10) },
  });
  revalidatePath(`/relacionamento/clientes/${d.clientId}`);
  return { ok: true, senha };
}

export async function novaSenhaDoLojista(id: string): Promise<{ ok: boolean; senha?: string }> {
  await podeGerenciar();
  const senha = senhaProvisoria();
  const l = await prisma.lojista.update({ where: { id }, data: { senhaHash: await bcrypt.hash(senha, 10), trocarSenha: true } });
  revalidatePath(`/relacionamento/clientes/${l.clientId}`);
  return { ok: true, senha };
}

export async function ativarLojista(id: string, ativo: boolean) {
  await podeGerenciar();
  const l = await prisma.lojista.update({ where: { id }, data: { ativo } });
  revalidatePath(`/relacionamento/clientes/${l.clientId}`);
  return { ok: true };
}

/** Pergunta à Áquila pelo app. */
export async function perguntarAquila(pergunta: string, historico: { de: "eu" | "falcao"; texto: string }[]): Promise<{ ok: boolean; resposta?: string; erro?: string }> {
  const l = await exigirLojista();
  try {
    const { perguntarAoFalcao } = await import("@/lib/loja/falcao-ia");
    const resposta = await perguntarAoFalcao({ clientId: l.clientId, ehDono: l.ehDono, nome: l.nome, pergunta: String(pergunta ?? ""), historico: Array.isArray(historico) ? historico.slice(-6) : [], canal: "painel" });
    return { ok: true, resposta };
  } catch (e) {
    console.error("[falcao]", e);
    return { ok: false, erro: "A Áquila não conseguiu responder agora. Tenta de novo em instantes." };
  }
}

/** O nome da loja como aparece no app (ex.: "R2 Multimarcas"). */
export async function salvarNomeNoApp(clientId: string, nome: string) {
  await podeGerenciar();
  await prisma.client.update({ where: { id: clientId }, data: { nomeNoApp: String(nome ?? "").trim().slice(0, 80) || null } });
  revalidatePath(`/relacionamento/clientes/${clientId}`);
  return { ok: true };
}

/** Simulação de financiamento (teste até a Credere): registra pra cobrança (R$ 1 por simulação). */
export async function simularFinanciamento(d: { clienteNome: string; cpf: string; nascimento: string; telefone: string; valorCents: number; entradaCents: number; prazo: number; consentiu: boolean; leadId?: string | null; retornoPct?: number | null }) {
  const l = await exigirLojista();
  const { simularTeste, comRetorno, PRAZOS, CUSTO_POR_SIMULACAO_CENTS } = await import("@/lib/loja/simulacao");
  const cfg = await (await import("@/lib/loja/config")).configDaLoja(l.clientId);
  const retornoPct = Math.max(0, Math.min(6, d.retornoPct === undefined || d.retornoPct === null ? cfg.retornoPct : Number(d.retornoPct) || 0));
  const cpf = String(d.cpf ?? "").replace(/\D/g, "");
  if (cpf.length !== 11) return { ok: false as const, erro: "CPF precisa ter 11 números." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.nascimento ?? ""))) return { ok: false as const, erro: "Informe a data de nascimento." };
  if (String(d.telefone ?? "").replace(/\D/g, "").length < 10) return { ok: false as const, erro: "Informe o telefone com DDD." };
  if (!d.consentiu) return { ok: false as const, erro: "O cliente precisa autorizar a consulta de crédito (LGPD)." };
  const valor = Math.round(Number(d.valorCents)), entrada = Math.max(0, Math.round(Number(d.entradaCents)));
  if (!(valor >= 500_000)) return { ok: false as const, erro: "Informe o valor do carro." };
  if (entrada >= valor) return { ok: false as const, erro: "A entrada é maior que o valor do carro." };
  const prazo = (PRAZOS as readonly number[]).includes(Number(d.prazo)) ? Number(d.prazo) : 48;
  const resultado = simularTeste({ cpf, valorCents: valor, entradaCents: entrada, prazo }).map((r) => comRetorno(r, retornoPct, cfg.acordos[r.banco]));
  await prisma.lojaSimulacao.create({
    data: { clientId: l.clientId, lojistaId: l.id, leadId: d.leadId || null, clienteNome: String(d.clienteNome ?? "").slice(0, 120) || null, cpfFinal: cpf.slice(-3), valorCents: valor, entradaCents: entrada, prazo, resultado: resultado as never, teste: true, custoCents: CUSTO_POR_SIMULACAO_CENTS, retornoPct, consentimentoEm: new Date() },
  });
  // No CRM: a simulação vira nota na conversa do lead e o lead vai pra "Proposta / simulação".
  if (d.leadId) {
    const lead = await prisma.lojaLead.findFirst({ where: { id: String(d.leadId), clientId: l.clientId }, select: { id: true, etapa: true } });
    if (lead) {
      const ok = resultado.filter((x) => x.status !== "recusado");
      const melhor = ok.filter((x) => x.status === "aprovado").sort((a, b) => (a.parcelaCents ?? 0) - (b.parcelaCents ?? 0))[0];
      const R = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
      await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "nota", via: "nota", autorId: l.id, texto: `Simulação: ${ok.length}/${resultado.length} bancos aprovaram${melhor ? ` · melhor: ${melhor.banco} ${prazo}x de ${R(melhor.parcelaCents!)}` : ""} (entrada ${R(entrada)}).` } });
      if (["novo", "atendimento", "visita"].includes(lead.etapa)) await prisma.lojaLead.update({ where: { id: lead.id }, data: { etapa: "proposta" } });
    }
  }
  revalidatePath("/loja/simulacao");
  return { ok: true as const, resultado };
}

// ── Integrador ───────────────────────────────────────────────────────────────


export async function criarAnuncioDoIntegrador(d: { carroId?: string | null; titulo: string; descricao: string; precoCents: number | null; km: number | null; ano: string; fotos: string[]; destinos: string[] }) {
  const l = await exigirLojista();
  const titulo = String(d.titulo ?? "").trim().slice(0, 150);
  const descricao = String(d.descricao ?? "").trim().slice(0, 5000);
  if (titulo.length < 3) return { ok: false as const, erro: "Escreva o título do anúncio." };
  if (descricao.length < 10) return { ok: false as const, erro: "Escreva a descrição (ou peça pra Áquila escrever)." };
  const destinos = (Array.isArray(d.destinos) ? d.destinos : []).filter((x) => IDS_DOS_DESTINOS.includes(x));
  if (!destinos.length) return { ok: false as const, erro: "Escolha pelo menos um lugar pra publicar." };
  const fotos = (Array.isArray(d.fotos) ? d.fotos : []).filter((u) => /^https?:\/\//.test(String(u))).slice(0, 20);
  // Por enquanto nenhum destino está ligado: o anúncio fica pronto e cada destino "aguardando integração".
  await prisma.lojaAnuncio.create({
    data: { clientId: l.clientId, carroId: d.carroId || null, titulo, descricao, precoCents: Number(d.precoCents) || null, km: Number(d.km) || null, ano: String(d.ano ?? "").slice(0, 20) || null, fotos, destinos: destinos.map((x) => ({ destino: x, status: "aguardando", msg: "Aguardando a integração com este canal" })), criadoPorId: l.id },
  });
  revalidatePath("/loja/integrador");
  return { ok: true as const };
}

export async function descricaoComIa(d: { titulo: string; precoCents: number | null; km: number | null; ano: string }) {
  const l = await exigirLojista();
  try {
    const { z } = await import("zod");
    const { gerarJson } = await import("@/lib/ai/client");
    const r = await gerarJson({
      system: "Você escreve anúncios de carros seminovos pra loja: texto curto, vendedor, sem exagero e SEM inventar opcionais ou estado que não foram informados. Estrutura: 1 linha de impacto, 3 a 5 pontos com •, e chamada pro WhatsApp. Português do Brasil.",
      user: `Loja: ${l.client.nomeNoApp || l.client.companyName}${l.client.city ? ` (${l.client.city})` : ""}\nCarro: ${d.titulo}\nAno: ${d.ano || "—"}\nKm: ${d.km ?? "—"}\nPreço: ${d.precoCents ? (d.precoCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}`,
      schema: z.object({ descricao: z.string() }),
      maxTokens: 800, funcao: "integrador", nivel: "simples",
    });
    return { ok: true as const, descricao: r.dados.descricao };
  } catch (e) {
    console.error("[integrador]", e);
    return { ok: false as const, erro: "A Áquila não conseguiu escrever agora." };
  }
}

// ── CRM ──────────────────────────────────────────────────────────────────────

/** O lead, se este lojista pode mexer nele (dono: todos da loja; vendedor: os dele e os sem dono). */
async function leadDoLojista(id: string) {
  const l = await exigirLojista();
  const lead = await prisma.lojaLead.findFirst({ where: { id: String(id), clientId: l.clientId } });
  if (!lead || (!l.ehDono && lead.vendedorId && lead.vendedorId !== l.id)) return null;
  return { l, lead };
}

export async function criarLead(d: { nome: string; telefone: string; origem: string; carroInteresse: string; valorCents?: number | null }) {
  const l = await exigirLojista();
  const nome = String(d.nome ?? "").trim().slice(0, 120);
  if (nome.length < 2) return { ok: false as const, erro: "Escreva o nome do cliente." };
  const { ORIGENS } = await import("@/lib/loja/crm");
  const lead = await prisma.lojaLead.create({
    data: { clientId: l.clientId, nome, telefone: String(d.telefone ?? "").replace(/\D/g, "") || null, origem: ORIGENS[d.origem] ? d.origem : "loja", carroInteresse: String(d.carroInteresse ?? "").trim().slice(0, 150) || null, valorCents: Number(d.valorCents) || null, vendedorId: l.id },
  });
  revalidatePath("/loja/crm");
  return { ok: true as const, id: lead.id };
}

export async function moverLead(id: string, etapa: string, motivoPerda?: string | null) {
  const x = await leadDoLojista(id);
  if (!x) return { ok: false };
  const { etapas } = await (await import("@/lib/loja/config")).configDaLoja(x.l.clientId);
  if (!etapas.some((e) => e.id === etapa)) return { ok: false };
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { etapa, motivoPerda: etapa === "perdido" ? String(motivoPerda ?? "").slice(0, 120) || x.lead.motivoPerda : null, vendedorId: x.lead.vendedorId ?? (x.l.ehDono ? null : x.l.id) } });
  revalidatePath("/loja/crm");
  revalidatePath(`/loja/crm/${id}`);
  return { ok: true };
}

export async function atualizarLead(id: string, d: { carroInteresse?: string; valorCents?: number | null; proximoContato?: string | null; vendedorId?: string | null; nome?: string }) {
  const x = await leadDoLojista(id);
  if (!x) return { ok: false };
  const prox = d.proximoContato ? new Date(d.proximoContato) : null;
  await prisma.lojaLead.update({
    where: { id: x.lead.id },
    data: {
      ...(d.nome !== undefined && d.nome.trim().length >= 2 ? { nome: d.nome.trim().slice(0, 120) } : {}),
      ...(d.carroInteresse !== undefined ? { carroInteresse: d.carroInteresse.trim().slice(0, 150) || null } : {}),
      ...(d.valorCents !== undefined ? { valorCents: Number(d.valorCents) || null } : {}),
      ...(d.proximoContato !== undefined ? { proximoContato: prox && !isNaN(prox.getTime()) ? prox : null } : {}),
      ...(d.vendedorId !== undefined && x.l.ehDono ? { vendedorId: d.vendedorId || null } : {}),
    },
  });
  revalidatePath(`/loja/crm/${id}`);
  revalidatePath("/loja/crm");
  return { ok: true };
}

/** Responder o cliente: manda pelo WhatsApp da loja (se ligado) e espelha na conversa; sem WhatsApp ligado, fica como registro. */
export async function responderLead(id: string, texto: string, comoNota = false) {
  const x = await leadDoLojista(id);
  const t = String(texto ?? "").trim().slice(0, 4000);
  if (!x || !t) return { ok: false as const, erro: "Mensagem vazia." };
  let via = comoNota ? "nota" : "registro";
  let erro: string | null = null;
  if (!comoNota && x.lead.telefone) {
    const w = await prisma.lojaWhatsapp.findUnique({ where: { clientId: x.l.clientId } });
    const ct = process.env.ZAPI_CLIENT_TOKEN?.trim();
    if (w?.zapiInstancia && w.zapiToken && ct) {
      try {
        const base = process.env.ZAPI_BASE_URL?.trim() || "https://api.z-api.io";
        const r = await fetch(`${base}/instances/${w.zapiInstancia}/token/${w.zapiToken}/send-text`, { method: "POST", headers: { "Content-Type": "application/json", "Client-Token": ct }, body: JSON.stringify({ phone: x.lead.telefone, message: t }), signal: AbortSignal.timeout(20_000) });
        if (r.ok) via = "whatsapp"; else erro = `WhatsApp recusou (${r.status})`;
      } catch { erro = "WhatsApp não respondeu"; }
    }
  }
  await prisma.lojaLeadMensagem.create({ data: { leadId: x.lead.id, de: comoNota ? "nota" : "loja", texto: t, via, autorId: x.l.id } });
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { ultimaMensagemEm: new Date(), naoLidas: 0, ...(x.lead.etapa === "novo" && !comoNota ? { etapa: "atendimento" } : {}), vendedorId: x.lead.vendedorId ?? (x.l.ehDono ? null : x.l.id) } });
  revalidatePath(`/loja/crm/${id}`);
  return { ok: true as const, via, erro };
}

/** A Áquila analisa o atendimento deste lead (nota, o que foi bem, o que faltou, próximo passo e mensagem pronta). */
export async function analisarAtendimento(id: string) {
  const x = await leadDoLojista(id);
  if (!x) return { ok: false as const, erro: "Lead não encontrado." };
  const msgs = await prisma.lojaLeadMensagem.findMany({ where: { leadId: x.lead.id }, orderBy: { criadoEm: "asc" }, take: 80 });
  if (msgs.length === 0) return { ok: false as const, erro: "Ainda não tem conversa pra analisar." };
  try {
    const { z } = await import("zod");
    const { gerarJson } = await import("@/lib/ai/client");
    const autores = new Map((await prisma.lojista.findMany({ where: { clientId: x.l.clientId }, select: { id: true, nome: true } })).map((a) => [a.id, a.nome.split(" ")[0]]));
    const quem = (m: (typeof msgs)[number]) => (m.de === "cliente" ? "CLIENTE" : m.de === "nota" ? "NOTA INTERNA" : m.via === "ia" ? "IA DA LOJA" : `VENDEDOR${m.autorId && autores.get(m.autorId) ? ` (${autores.get(m.autorId)})` : ""}`);
    const conversa = msgs.map((m) => `[${m.criadoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}] ${quem(m)}: ${m.texto.replace(/^\*[^*]+:\*\n/, "")}`).join("\n");
    // Fatos medidos (a IA não precisa adivinhar): quanto a loja demorou pra responder cada vez que o cliente escreveu.
    const esperas: number[] = []; let semResposta = 0;
    for (let k = 0; k < msgs.length; k++) {
      if (msgs[k].de !== "cliente" || (k > 0 && msgs[k - 1].de === "cliente")) continue;
      const resp = msgs.slice(k + 1).find((m) => m.de === "loja");
      if (resp) esperas.push((resp.criadoEm.getTime() - msgs[k].criadoEm.getTime()) / 60_000); else semResposta++;
    }
    const fmt = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1).replace(".", ",")} h`);
    const ultimaDoCliente = [...msgs].reverse().find((m) => m.de !== "nota")?.de === "cliente";
    const fatos = [
      esperas.length ? `Tempo de resposta da loja: média ${fmt(esperas.reduce((a, b) => a + b, 0) / esperas.length)}, pior ${fmt(Math.max(...esperas))}.` : "A loja ainda não respondeu nenhuma vez.",
      semResposta ? `Mensagens do cliente SEM resposta: ${semResposta}.` : null,
      ultimaDoCliente ? "A ÚLTIMA mensagem é do cliente: ele está esperando." : null,
      `Mensagens do vendedor: ${msgs.filter((m) => m.de === "loja" && m.via !== "ia").length} · do cliente: ${msgs.filter((m) => m.de === "cliente").length}.`,
    ].filter(Boolean).join("\n");
    const r = await gerarJson({
      system: `Você é o FALCÃO, gerente de vendas EXIGENTE de loja de carros, avaliando o atendimento de um vendedor no WhatsApp. Seja criterioso, direto e sem passar a mão na cabeça: aponte cada erro com o trecho exato. Fala simples, de gerente pra vendedor (pode ser duro, nunca ofensivo). Nunca culpe a agência, o anúncio ou o lead: o foco é o atendimento.

CRITÉRIOS (cada um pesa na nota):
1. Velocidade: até 5 min = ótimo; 5–15 = ok; 15–60 = ruim; +1h = grave; cliente esperando sem resposta = gravíssimo.
2. Tom: educação, simpatia, chamar pelo nome. Resposta SECA ("sim", "tem", "ok", "62 mil"), grossa, impaciente, com tom de "tanto faz" ou sem cumprimentar = erro sério — cite a frase.
3. Português e clareza: abreviação excessiva, erro feio, mensagem confusa ou picotada demais.
4. Apresentou o carro de verdade: fotos/vídeo, diferenciais, estado — não só o preço jogado.
5. Conduziu a venda: fez PERGUNTAS (pra quem é, uso, pagamento, entrada, troca), não só respondeu.
6. Convite pra visita/test drive com dia e horário concreto.
7. Contornou objeção (preço, troca, crédito) com argumento — sem dar desconto de cara nem ignorar.
8. Fechou cada mensagem com pergunta/próximo passo (não deixou a conversa morrer).
9. Follow-up quando o cliente sumiu.

NOTA (seja rígido): 9–10 só pra atendimento exemplar em TODOS os pontos; 7–8 bom com falhas pequenas; 5–6 mediano/mecânico; 3–4 ruim (seco, lento ou sem condução); 0–2 péssimo (grosso, sumiu, deixou o cliente no vácuo). Cliente esperando sem resposta → no máximo 4. Resposta grossa → no máximo 3.

"frases": as mensagens do VENDEDOR que estavam ruins — copie o trecho exato, diga o problema em poucas palavras e reescreva como deveria ter sido. Se não houver, lista vazia. "erros": o que faltou/errou, específico (nada genérico). "acertos": só o que foi bom de verdade (pode ser vazio). "mensagemSugerida": a próxima mensagem pronta pra mandar agora. Use só o que está na conversa.`,
      user: `Carro de interesse: ${x.lead.carroInteresse ?? "—"}\nEtapa: ${x.lead.etapa}\n\nFATOS MEDIDOS:\n${fatos}\n\nCONVERSA:\n${conversa}`,
      schema: z.object({ nota: z.number().min(0).max(10), resumo: z.string(), acertos: z.array(z.string()), erros: z.array(z.string()), frases: z.array(z.object({ trecho: z.string(), problema: z.string(), melhor: z.string() })), proximoPasso: z.string(), mensagemSugerida: z.string() }),
      maxTokens: 2500, funcao: "falcao-crm", nivel: "resposta",
    });
    await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { analiseIa: { ...r.dados, em: new Date().toISOString() } } });
    revalidatePath(`/loja/crm/${id}`);
    return { ok: true as const };
  } catch (e) {
    console.error("[falcao crm]", e);
    return { ok: false as const, erro: "A Áquila não conseguiu analisar agora." };
  }
}

/** Equipe Legacy: gera o link do espelhamento do WhatsApp da loja (vai no webhook da Z-API da loja). */
export async function ligarWhatsappDaLoja(clientId: string, d: { numero?: string; zapiInstancia?: string; zapiToken?: string }) {
  await podeGerenciar();
  const atual = await prisma.lojaWhatsapp.findUnique({ where: { clientId } });
  const segredo = atual?.segredo ?? randomBytes(18).toString("base64url");
  const dados = { numero: String(d.numero ?? "").replace(/\D/g, "") || null, zapiInstancia: String(d.zapiInstancia ?? "").trim() || atual?.zapiInstancia || null, zapiToken: String(d.zapiToken ?? "").trim() || atual?.zapiToken || null };
  await prisma.lojaWhatsapp.upsert({ where: { clientId }, create: { clientId, segredo, ...dados }, update: dados });
  revalidatePath(`/relacionamento/clientes/${clientId}`);
  return { ok: true, caminho: `/api/loja/whatsapp/${segredo}` };
}

// ── Chat do vendedor ─────────────────────────────────────────────────────────

/**
 * Manda no chat do lead: texto, foto (data URL jpeg) ou áudio (data URL). Sai pelo WhatsApp da loja assinado com o nome do
 * vendedor ("*Carlos:*") quando a loja quer; fica espelhado na conversa com o autor (o identificador interno).
 */
export async function enviarNoChat(id: string, d: { texto?: string; imagem?: string; audio?: string; legenda?: string }) {
  const x = await leadDoLojista(id);
  if (!x) return { ok: false as const, erro: "Conversa não encontrada." };
  const texto = String(d.texto ?? "").trim().slice(0, 4000);
  const imagem = typeof d.imagem === "string" && (/^data:image\/(jpeg|png|webp);base64,/.test(d.imagem) || /^https:\/\/\S+$/.test(d.imagem)) && d.imagem.length < 3_000_000 ? d.imagem : null;
  const audio = typeof d.audio === "string" && /^data:audio\/[\w.+-]+(;codecs=[\w.]+)?;base64,/.test(d.audio) && d.audio.length < 4_000_000 ? d.audio : null;
  if (!texto && !imagem && !audio) return { ok: false as const, erro: "Nada pra mandar." };
  const w = await prisma.lojaWhatsapp.findUnique({ where: { clientId: x.l.clientId }, select: { assinar: true } });
  const assinatura = w?.assinar !== false ? `*${x.l.nome.split(" ")[0]}:*\n` : "";
  const { enviarPelaLoja } = await import("@/lib/loja/zap");
  let r: Awaited<ReturnType<typeof enviarPelaLoja>> = { ok: false, erro: "Sem telefone" };
  // Loja que só tem o WhatsApp ligado na Áquila: o texto sai por lá, sem precisar cadastrar o mesmo número duas vezes.
  const daAquila = !!x.lead.telefone && (await vemDaAquila(x.lead.id));
  let idNaAquila: string | null = null;
  const temZapi = !!(await prisma.lojaWhatsapp.findFirst({ where: { clientId: x.l.clientId, zapiInstancia: { not: null }, zapiToken: { not: null } }, select: { clientId: true } }));
  if (daAquila && !temZapi && !imagem && !audio) {
    const pela = await pedirAAquila<{ mensagemId?: string }>(x.l.clientId, { acao: "enviar", phone: x.lead.telefone!, texto: `${assinatura}${texto}` });
    if (pela.ok) { idNaAquila = pela.mensagemId ?? null; r = { ok: true, id: null }; } else r = { ok: false, erro: pela.erro };
  } else if (x.lead.telefone) {
    // Pausa a Áquila ANTES de falar: se o cliente responder na hora, os dois não respondem juntos.
    if (daAquila && x.lead.iaAtiva) await pedirAAquila(x.l.clientId, { acao: "pausar", phone: x.lead.telefone });
    r = imagem ? await enviarPelaLoja(x.l.clientId, x.lead.telefone, { imagem, legenda: String(d.legenda ?? texto).trim() ? `${assinatura}${String(d.legenda ?? texto).trim()}` : "" })
      : audio ? await enviarPelaLoja(x.l.clientId, x.lead.telefone, { audio })
      : await enviarPelaLoja(x.l.clientId, x.lead.telefone, { texto: `${assinatura}${texto}` });
  }
  const externoId = idNaAquila ? `aquila:${idNaAquila}` : r.ok && r.id ? `${x.l.clientId}:${r.id}` : null;
  const guardar = {
      leadId: x.lead.id, de: "loja", autorId: x.l.id, via: r.ok ? "whatsapp" : "registro",
      texto: imagem ? (String(d.legenda ?? texto) || "📷 Foto") : audio ? "🎤 Áudio" : texto,
      midiaUrl: imagem ?? audio, midiaTipo: imagem ? "imagem" : audio ? "audio" : null,
      externoId,
  };
  // A Áquila devolve a conversa pela ponte e pode chegar primeiro: aí só completa a que já está gravada, com o nome do vendedor.
  if (externoId) await prisma.lojaLeadMensagem.upsert({ where: { externoId }, create: guardar, update: { autorId: x.l.id, texto: guardar.texto, via: guardar.via } });
  else await prisma.lojaLeadMensagem.create({ data: guardar });
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { ultimaMensagemEm: new Date(), naoLidas: 0, ...(x.lead.etapa === "novo" ? { etapa: "atendimento" } : {}), vendedorId: x.lead.vendedorId ?? x.l.id, iaAtiva: false } });
  revalidatePath(`/loja/conversas/${id}`);
  if (x.lead.nome === NOME_DE_TESTE && !x.lead.telefone) await responderComoClienteDeTeste(x.lead.id);
  return { ok: true as const, enviado: r.ok, aviso: r.ok ? null : r.erro };
}

/** Mensagens novas da conversa (o chat pergunta de tempos em tempos). */
export async function mensagensDoChat(id: string, depoisDe?: string | null) {
  const x = await leadDoLojista(id);
  if (!x) return [];
  const ms = await prisma.lojaLeadMensagem.findMany({
    where: { leadId: x.lead.id, ...(depoisDe ? { criadoEm: { gt: new Date(depoisDe) } } : {}) },
    orderBy: { criadoEm: "asc" }, take: 300,
  });
  if (x.lead.naoLidas) await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { naoLidas: 0 } });
  const autores = new Map((await prisma.lojista.findMany({ where: { clientId: x.l.clientId }, select: { id: true, nome: true } })).map((a) => [a.id, a.nome.split(" ")[0]]));
  return ms.map((m) => ({ id: m.id, de: m.de, texto: m.texto, via: m.via, midiaUrl: m.midiaUrl, midiaTipo: m.midiaTipo, autor: m.autorId ? autores.get(m.autorId) ?? null : null, em: m.criadoEm.toISOString() }));
}

// ── Ajustes da loja (só o dono) ─────────────────────────────────────────────

export async function salvarAjustesDaLoja(d: { etapas: { id: string; nome: string; cor: string }[]; retornoPct: number; acordos: Record<string, unknown>; iaAtende: boolean; rodizio: boolean; assinar: boolean; confirmarVisitas?: boolean; repasseMin?: number; repasseHorario?: boolean; comissao?: { tipo: string; valor: number } }) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false as const, erro: "Só o dono mexe nos ajustes." };
  const { etapasDe } = await import("@/lib/loja/crm");
  const { acordosDe } = await import("@/lib/loja/acordos");
  // ids novos viram slug; etapas que somem levam os leads delas pra "novo" (nada some do funil).
  const etapas = etapasDe((Array.isArray(d.etapas) ? d.etapas : []).slice(0, 15).map((e) => ({ ...e, id: /^[a-z0-9_]{2,30}$/.test(e.id) ? e.id : `e_${Math.random().toString(36).slice(2, 8)}` })));
  const ids = etapas.map((e) => e.id);
  const dados = { etapas: etapas as never, retornoPct: Math.max(0, Math.min(6, Number(d.retornoPct) || 0)), acordos: acordosDe(d.acordos) as never, iaAtende: !!d.iaAtende, rodizio: !!d.rodizio, confirmarVisitas: !!d.confirmarVisitas, repasseMin: Math.max(0, Math.min(240, Math.round(Number(d.repasseMin) || 0))), repasseHorario: d.repasseHorario !== false,
    comissaoTipo: ["valor", "pct"].includes(d.comissao?.tipo ?? "") ? d.comissao!.tipo : "nenhuma",
    comissaoValor: Math.max(0, Math.min(d.comissao?.tipo === "pct" ? 2000 : 10_000_000, Math.round(Number(d.comissao?.valor) || 0))) };
  await prisma.lojaConfig.upsert({ where: { clientId: l.clientId }, create: { clientId: l.clientId, ...dados }, update: dados });
  await prisma.lojaLead.updateMany({ where: { clientId: l.clientId, etapa: { notIn: ids } }, data: { etapa: "novo" } });
  await prisma.lojaWhatsapp.updateMany({ where: { clientId: l.clientId }, data: { assinar: !!d.assinar } });
  revalidatePath("/loja", "layout");
  return { ok: true as const };
}

/** Vendedor pega pra si um lead sem dono. */
export async function assumirLead(id: string): Promise<{ ok: boolean; aviso?: string }> {
  const x = await leadDoLojista(id);
  if (!x) return { ok: false };
  // A Áquila para ANTES de o lead ser marcado como assumido. Se ela não atender o pedido, a pessoa fica sabendo.
  const parou = x.lead.telefone && (await vemDaAquila(x.lead.id)) ? await pedirAAquila(x.l.clientId, { acao: "pausar", phone: x.lead.telefone }) : null;
  // Assumir = o lead é meu e o atendimento começou (sai de "Novos").
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { vendedorId: x.lead.vendedorId ?? x.l.id, iaAtiva: false, ...(x.lead.etapa === "novo" ? { etapa: "atendimento" } : {}) } });
  await prisma.lojaLeadMensagem.create({ data: { leadId: x.lead.id, de: "nota", via: "nota", autorId: x.l.id, texto: "assumiu o atendimento." } });
  revalidatePath(`/loja/conversas/${id}`); revalidatePath("/loja/conversas"); revalidatePath("/loja/crm"); revalidatePath("/loja");
  return parou && !parou.ok ? { ok: true, aviso: "O cliente é seu, mas não consegui pausar a Áquila. Ela para assim que você mandar a primeira mensagem." } : { ok: true };
}

/** Devolve a conversa: a Áquila volta a responder o cliente. */
export async function devolverParaAquila(id: string): Promise<{ ok: boolean; erro?: string }> {
  const x = await leadDoLojista(id);
  if (!x?.lead.telefone) return { ok: false, erro: "Este cliente não tem WhatsApp." };
  if (await vemDaAquila(x.lead.id)) {
    const r = await pedirAAquila(x.l.clientId, { acao: "devolver", phone: x.lead.telefone });
    if (!r.ok) return { ok: false, erro: r.erro };
  } else {
    // Loja sem a Áquila completa: quem atende é a IA do próprio app, se ela estiver ligada em Ajustes.
    const cfg = await prisma.lojaConfig.findUnique({ where: { clientId: x.l.clientId }, select: { iaAtende: true } });
    if (!cfg?.iaAtende) return { ok: false, erro: "A Áquila não está ligada nesta loja." };
  }
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { iaAtiva: true } });
  await prisma.lojaLeadMensagem.create({ data: { leadId: x.lead.id, de: "nota", via: "nota", autorId: x.l.id, texto: "devolveu o atendimento para a Áquila." } });
  revalidatePath(`/loja/conversas/${id}`); revalidatePath("/loja/conversas"); revalidatePath("/loja");
  return { ok: true };
}

/** Quem está atendendo agora (a conversa aberta pergunta de tempos em tempos). */
export async function quemAtende(id: string): Promise<{ aquila: boolean } | null> {
  const x = await leadDoLojista(id);
  return x ? { aquila: x.lead.iaAtiva } : null;
}

export async function salvarAjustesDaAquila(ajustes: Partial<AjustesDaAquila>): Promise<{ ok: true; ajustes: AjustesDaAquila } | { ok: false; erro: string }> {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false, erro: "Só o dono pode mudar isso." };
  const r = await pedirAAquila<{ ajustes: AjustesDaAquila }>(l.clientId, { acao: "ajustar", ajustes });
  if (r.ok) revalidatePath("/loja/ajustes");
  return r.ok ? { ok: true, ajustes: r.ajustes } : { ok: false, erro: r.erro };
}

/** Pro sininho do app: quantas mensagens não lidas e quais leads chegaram pra mim. */
const ultimoRepasse = new Map<string, number>();
export async function avisosDaLoja() {
  const l = await exigirLojista();
  if (Date.now() - (ultimoRepasse.get(l.clientId) ?? 0) > 60_000) {
    ultimoRepasse.set(l.clientId, Date.now());
    await (await import("@/lib/loja/repasse")).rodarRepasse(l.clientId).catch(() => 0);
  }
  const where = { clientId: l.clientId, naoLidas: { gt: 0 }, ...(l.ehDono ? {} : { OR: [{ vendedorId: l.id }, { vendedorId: null }] }) };
  const [soma, ultimo] = await Promise.all([
    prisma.lojaLead.aggregate({ where, _sum: { naoLidas: true } }),
    prisma.lojaLead.findFirst({ where, orderBy: { ultimaMensagemEm: { sort: "desc", nulls: "last" } }, select: { id: true, nome: true, ultimaMensagemEm: true, mensagens: { orderBy: { criadoEm: "desc" }, take: 1, select: { texto: true } } } }),
  ]);
  return { naoLidas: soma._sum.naoLidas ?? 0, ultimo: ultimo ? { id: ultimo.id, nome: ultimo.nome, texto: ultimo.mensagens[0]?.texto ?? "", em: ultimo.ultimaMensagemEm?.toISOString() ?? null } : null };
}

// ── Estoque e financeiro (custos, vendas, DRE) ──────────────────────────────

async function carroDaLoja(clientId: string, id: string | null | undefined) {
  if (!id) return null;
  return prisma.estoqueCarro.findFirst({ where: { id: String(id), clientId }, select: { id: true, titulo: true } });
}
const centavos = (v: unknown) => Math.round(Number(String(v ?? "").replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")) * 100) || 0;

export async function lancarCusto(d: { carroId?: string | null; categoria: string; descricao?: string; valor: string | number; data?: string }) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false as const, erro: "Só o dono lança custos." };
  const { CATEGORIAS_DO_CARRO, CATEGORIAS_DA_LOJA } = await import("@/lib/loja/financeiro-tipos");
  const carro = await carroDaLoja(l.clientId, d.carroId);
  if (d.carroId && !carro) return { ok: false as const, erro: "Carro não encontrado." };
  const cats = carro ? CATEGORIAS_DO_CARRO : CATEGORIAS_DA_LOJA;
  const categoria = cats.includes(d.categoria) ? d.categoria : "Outros";
  const valorCents = centavos(d.valor);
  if (valorCents <= 0 && !(categoria === "Comissão" && carro)) return { ok: false as const, erro: "Informe o valor." };
  const data = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data ?? "")) ? new Date(`${d.data}T12:00:00-03:00`) : new Date();
  await prisma.lojaCusto.create({ data: { clientId: l.clientId, carroId: carro?.id ?? null, categoria, descricao: String(d.descricao ?? "").trim().slice(0, 200) || null, valorCents, data, lojistaId: l.id } });
  revalidatePath("/loja/estoque", "layout"); revalidatePath("/loja/financeiro");
  return { ok: true as const };
}

export async function apagarCusto(id: string) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false };
  await prisma.lojaCusto.deleteMany({ where: { id: String(id), clientId: l.clientId } });
  revalidatePath("/loja/estoque", "layout"); revalidatePath("/loja/financeiro");
  return { ok: true };
}

export async function registrarVendaDoCarro(d: { carroId: string; valor: string | number; retorno?: string | number; forma: string; data?: string }) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false as const, erro: "Só o dono registra a venda." };
  const carro = await carroDaLoja(l.clientId, d.carroId);
  if (!carro) return { ok: false as const, erro: "Carro não encontrado." };
  const vendaCents = centavos(d.valor);
  if (vendaCents <= 0) return { ok: false as const, erro: "Informe por quanto vendeu." };
  const vendidoEm = /^\d{4}-\d{2}-\d{2}$/.test(String(d.data ?? "")) ? new Date(`${d.data}T12:00:00-03:00`) : new Date();
  const dados = { titulo: carro.titulo, vendaCents, retornoCents: centavos(d.retorno), forma: ["avista", "financiado", "troca"].includes(d.forma) ? d.forma : "avista", vendidoEm, vendedorId: l.id };
  await prisma.lojaVendaCarro.upsert({ where: { carroId: carro.id }, create: { clientId: l.clientId, carroId: carro.id, ...dados }, update: dados });
  revalidatePath("/loja/estoque", "layout"); revalidatePath("/loja/financeiro");
  return { ok: true as const };
}

export async function desfazerVenda(carroId: string) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false };
  await prisma.lojaVendaCarro.deleteMany({ where: { carroId: String(carroId), clientId: l.clientId } });
  revalidatePath("/loja/estoque", "layout"); revalidatePath("/loja/financeiro");
  return { ok: true };
}

// ── Conversa de teste (pra loja testar o chat sem WhatsApp ligado) ─────────
const NOME_DE_TESTE = "Cliente teste 🧪";
const RESPOSTAS_DE_TESTE = [
  "Legal! E qual o menor preço que vocês fazem nele?",
  "Aceita meu carro na troca? Tenho um Onix 2019 com 60 mil km.",
  "Consegue simular em 48x? Tenho uns 20 mil de entrada.",
  "Me manda mais fotos dele, por favor 🙏",
  "Posso passar aí amanhã à tarde pra ver?",
  "Fechado! Vou levar minha esposa pra ver também 😄",
];

export async function criarConversaDeTeste() {
  const l = await exigirLojista();
  const carro = await prisma.estoqueCarro.findFirst({ where: { clientId: l.clientId, sumiuEm: null }, orderBy: { primeiraVezEm: "desc" }, select: { titulo: true, precoCents: true } });
  const lead = await prisma.lojaLead.create({ data: { clientId: l.clientId, nome: NOME_DE_TESTE, telefone: null, origem: "whatsapp", carroInteresse: carro?.titulo ?? "Jeep Compass", valorCents: carro?.precoCents ?? null, vendedorId: l.id, ultimaMensagemEm: new Date(), naoLidas: 1 } });
  await prisma.lojaLeadMensagem.create({ data: { leadId: lead.id, de: "cliente", via: "whatsapp", texto: `Oi! Vi o anúncio do ${carro?.titulo ?? "Compass"}, ainda tá disponível? Tem foto?` } });
  revalidatePath("/loja/conversas");
  return { ok: true as const, id: lead.id };
}

/** Na conversa de teste, o "cliente" responde sozinho uns segundos depois. */
async function responderComoClienteDeTeste(leadId: string) {
  const { after } = await import("next/server");
  after(async () => {
    await new Promise((r) => setTimeout(r, 3500));
    const n = await prisma.lojaLeadMensagem.count({ where: { leadId, de: "cliente" } });
    await prisma.lojaLeadMensagem.create({ data: { leadId, de: "cliente", via: "whatsapp", texto: RESPOSTAS_DE_TESTE[(n - 1) % RESPOSTAS_DE_TESTE.length] } });
    await prisma.lojaLead.update({ where: { id: leadId }, data: { ultimaMensagemEm: new Date(), naoLidas: { increment: 1 } } });
  });
}

/** As fotos do carro na página do site da loja (até 6), pro vendedor escolher quais mandar no chat. */
export async function fotosDoCarroNoSite(carroId: string) {
  const l = await exigirLojista();
  const c = await prisma.estoqueCarro.findFirst({ where: { id: String(carroId), clientId: l.clientId }, select: { url: true, foto: true } });
  if (!c) return [];
  const { enderecosDasFotos } = await import("@/lib/estoque/fotos");
  const r = await enderecosDasFotos(c.url).catch(() => null);
  const urls = r?.ok ? r.urls.filter((u) => u.startsWith("https://")) : [];
  return urls.length ? urls : c.foto?.startsWith("https://") ? [c.foto] : [];
}

/** Despesas fixas do mês (aluguel, salários…): entram no DRE de todo mês sozinhas. */
export async function salvarDespesasFixas(lista: { categoria: string; descricao: string; valorCents: number }[]) {
  const l = await exigirLojista();
  if (!l.ehDono) return { ok: false as const, erro: "Só o dono." };
  const { despesasFixasDe } = await import("@/lib/loja/financeiro-tipos");
  const despesasFixas = despesasFixasDe(lista) as never;
  await prisma.lojaConfig.upsert({ where: { clientId: l.clientId }, create: { clientId: l.clientId, despesasFixas }, update: { despesasFixas } });
  revalidatePath("/loja/financeiro");
  return { ok: true as const };
}

// ── Agenda de visitas, nota e ficha do lead ─────────────────────────────────

export async function agendarVisita(leadId: string, d: { dia: string; hora: string; obs?: string }) {
  const x = await leadDoLojista(leadId);
  if (!x) return { ok: false as const, erro: "Lead não encontrado." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dia) || !/^\d{2}:\d{2}$/.test(d.hora)) return { ok: false as const, erro: "Escolha dia e horário." };
  const { marcarVisita, quandoDe } = await import("@/lib/loja/leitor");
  const quando = quandoDe(d.dia, d.hora);
  if (quando.getTime() < Date.now() - 3600_000) return { ok: false as const, erro: "Essa data já passou." };
  await marcarVisita({ clientId: x.l.clientId, leadId: x.lead.id, quando, origem: "app", vendedorId: x.lead.vendedorId ?? x.l.id, carro: x.lead.carroInteresse, obs: String(d.obs ?? "").slice(0, 200) || null });
  await prisma.lojaLeadMensagem.create({ data: { leadId: x.lead.id, de: "nota", via: "nota", autorId: x.l.id, texto: `📅 Visita marcada: ${quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` } });
  revalidatePath("/loja/agenda"); revalidatePath(`/loja/conversas/${leadId}`); revalidatePath("/loja/crm");
  return { ok: true as const };
}

export async function mudarVisita(id: string, status: string) {
  const l = await exigirLojista();
  if (!["agendada", "confirmada", "veio", "nao_veio", "cancelada"].includes(status)) return { ok: false };
  const v = await prisma.lojaVisita.findFirst({ where: { id: String(id), clientId: l.clientId }, include: { lead: { select: { etapa: true, vendedorId: true } } } });
  if (!v || (!l.ehDono && v.lead.vendedorId && v.lead.vendedorId !== l.id)) return { ok: false };
  await prisma.lojaVisita.update({ where: { id: v.id }, data: { status } });
  const txt: Record<string, string> = { confirmada: "✅ Visita confirmada", veio: "🙌 Cliente veio na loja", nao_veio: "❌ Cliente não veio na visita", cancelada: "Visita cancelada", agendada: "Visita reaberta" };
  await prisma.lojaLeadMensagem.create({ data: { leadId: v.leadId, de: "nota", via: "nota", autorId: l.id, texto: txt[status] } });
  if (status === "veio" && ["novo", "atendimento", "visita"].includes(v.lead.etapa)) await prisma.lojaLead.update({ where: { id: v.leadId }, data: { etapa: "proposta" } });
  revalidatePath("/loja/agenda");
  return { ok: true };
}

/** Relê a conversa agora (nota do lead + ficha + visita combinada). */
export async function lerConversaAgora(leadId: string) {
  const x = await leadDoLojista(leadId);
  if (!x) return { ok: false as const, erro: "Lead não encontrado." };
  const { lerConversa } = await import("@/lib/loja/leitor");
  const ok = await lerConversa(x.lead.id, true);
  revalidatePath(`/loja/crm/${leadId}`); revalidatePath(`/loja/conversas/${leadId}`);
  return ok ? { ok: true as const } : { ok: false as const, erro: "Não deu pra ler a conversa agora." };
}

export async function salvarFicha(leadId: string, ficha: Record<string, unknown>) {
  const x = await leadDoLojista(leadId);
  if (!x) return { ok: false };
  const { juntarFicha } = await import("@/lib/loja/leitor");
  const limpa = Object.fromEntries(Object.entries(ficha).map(([k, v]) => [k, v === "" ? undefined : k === "entradaReais" ? Number(String(v).replace(/\./g, "").replace(",", ".")) || undefined : v]));
  // Campo apagado na tela = apaga mesmo (por isso não usa a antiga como base pro que veio vazio).
  const base = Object.fromEntries(Object.entries((x.lead.ficha as object) ?? {}).filter(([k]) => !(k in ficha)));
  await prisma.lojaLead.update({ where: { id: x.lead.id }, data: { ficha: juntarFicha(base, limpa) as never } });
  revalidatePath(`/loja/crm/${leadId}`);
  return { ok: true };
}
