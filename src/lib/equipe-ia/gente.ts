// Quem é a equipe de IA e como o dono fala com ela. Puro: nada aqui toca banco ou modelo, então dá pra conferir sozinho.

export const EQUIPE = [
  { id: "chefe", nome: "Helena", cargo: "Chefe de equipe", funcao: "Cuida da equipe interna: prioridades, prazos, quem está sobrecarregado e o que está parado. Conduz as reuniões e fecha as decisões. Corta tarefa que não traz resultado." },
  { id: "trafego", nome: "Caio", cargo: "Tráfego", funcao: "Cuida das campanhas das lojas: verba, custo por contato, qual carro anunciar, o que pausar. Só opina sobre resultado com número na mão. Defende o dinheiro do cliente." },
  { id: "relacao", nome: "Lia", cargo: "Relacionamento", funcao: "Cuida da relação com os lojistas: quem está satisfeito, quem está esfriando, risco de cancelamento e o que combinar na visita. Defende o ponto de vista do lojista." },
  { id: "publi", nome: "Nina", cargo: "Publicitária", funcao: "Cria ideias, roteiros e calendário para as lojas e para a Legacy. Pensa como publicitária: gancho, emoção, identificação e motivo para compartilhar. Mistura engajamento, confiança, bastidor e venda. Recusa ideia genérica ou que pareça catálogo." },
  { id: "comercial", nome: "Davi", cargo: "Comercial", funcao: "Cuida dos lojistas interessados na Legacy: primeiro contato, reunião, proposta e retorno. Defende faturamento novo com cliente que combina com a Legacy, sem prometer resultado." },
] as const;

export type AgenteId = (typeof EQUIPE)[number]["id"];
export type Agente = (typeof EQUIPE)[number];
export const IDS = EQUIPE.map((a) => a.id) as [AgenteId, ...AgenteId[]];
export const ehAgente = (v: unknown): v is AgenteId => typeof v === "string" && (IDS as string[]).includes(v);
export const agente = (id: AgenteId): Agente => EQUIPE.find((a) => a.id === id)!;

/** Só o básico: metas e regras da casa ficam no banco (aba Equipe de IA > Manual), nunca no código. */
export const MANUAL_INICIAL = `O QUE É A LEGACY
Empresa de Curitiba que ajuda lojas de carros a vender mais, com tráfego pago, conteúdo, atendimento e tecnologia.

METAS DO MÊS
(ainda não preenchido)

O QUE NÃO SE ACEITA
(ainda não preenchido)`;

export type Comando =
  | { tipo: "conversar"; agente: AgenteId; texto: string; explicito: boolean }
  | { tipo: "reuniao"; tema: string }
  | { tipo: "aprovar"; numero: number }
  | { tipo: "recusar"; numero: number; motivo: string }
  | { tipo: "ensinar"; para: AgenteId | "todos"; regra: string }
  | { tipo: "recados" }
  | { tipo: "avisos"; ligar: boolean };

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const NOMES = EQUIPE.map((a) => semAcento(a.nome).toLowerCase()).join("|");
const porNome = (n: string) => EQUIPE.find((a) => semAcento(a.nome).toLowerCase() === semAcento(n).toLowerCase())?.id;

/**
 * O que o dono quis dizer, ou null se não é com a equipe de IA (e a mensagem segue o caminho de sempre).
 *
 * Trabalha no texto sem acento, que tem o MESMO tamanho do original (cada letra vira uma), e recorta do original: a regra
 * ensinada e o tema da reunião ficam guardados com os acentos.
 */
export function lerComando(bruto: string): Comando | null {
  const texto = bruto.normalize("NFC").trim();
  const t = semAcento(texto).toLowerCase();
  if (t.length !== texto.length) return null; // letra composta estranha: melhor não recortar errado
  const resto = (m: RegExpMatchArray, grupo: string) => texto.slice(t.length - grupo.length).trim() || m[0];
  let m: RegExpMatchArray | null;

  if (/^(recados|mural)( da equipe| de ia)?[?!. ]*$/.test(t)) return { tipo: "recados" };
  if (/^equipe[,: ]+(pode parar de avisar|para de avisar|pare de avisar|fica quieta|silencio)[!. ]*$/.test(t)) return { tipo: "avisos", ligar: false };
  if (/^equipe[,: ]+(pode avisar|volta a avisar|pode falar)[!. ]*$/.test(t)) return { tipo: "avisos", ligar: true };
  if ((m = t.match(/^(?:aprova|aprovo|aprovado|aprovada)\s*#?\s*(\d{1,6})[!. ]*$/))) return { tipo: "aprovar", numero: Number(m[1]) };
  if ((m = t.match(/^(?:recusa|recuso|nega|nao aprova|nao aprovo)\s*#?\s*(\d{1,6})\b[\s,:.-]*(?:porque|pq|por que)?\s*([\s\S]*)$/)))
    return { tipo: "recusar", numero: Number(m[1]), motivo: m[2] ? resto(m, m[2]) : "" };
  if ((m = t.match(new RegExp(`^(?:ensina|ensine|ensinar)\\s+(?:a |o |ao |pra |para )*(${NOMES}|equipe|todos|todo mundo)\\s*(?:[:,]|que|a )\\s*([\\s\\S]+)$`))))
    return { tipo: "ensinar", para: porNome(m[1]) ?? "todos", regra: resto(m, m[2]) };
  // Exige vírgula ou dois-pontos: "reunião com o João amanhã" é agenda do comercial, não é com eles.
  if ((m = t.match(/^(?:equipe|reuniao (?:da|com a) equipe(?: de ia)?|reuniao de ia)\s*[,:]\s*([\s\S]{8,})$/))) return { tipo: "reuniao", tema: resto(m, m[1]) };
  if ((m = t.match(new RegExp(`^(?:(?:oi|ola|ei|fala|opa|bom dia|boa tarde|boa noite)[, ]+)?(${NOMES})(?![a-z])([\\s,:!.?]*)([\\s\\S]*)$`)))) {
    return { tipo: "conversar", agente: porNome(m[1])!, texto: m[3] ? resto(m, m[3]) : "Oi!", explicito: /[,:]/.test(m[2]) || !m[3] };
  }
  return null;
}
