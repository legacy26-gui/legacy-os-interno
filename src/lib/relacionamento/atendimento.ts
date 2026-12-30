// Em quanto tempo a loja responde quem chama. Puro.
//
// Conta só resposta de GENTE: a IA responde em segundos, e misturar esconderia justamente a demora do vendedor.

export interface MensagemDoLead {
  de: string;
  via: string;
  criadoEm: Date;
}

export interface Atendimento {
  /** Quantos leads tiveram a primeira mensagem do cliente no período. */
  conversas: number;
  /** A do meio, em minutos: um lead esquecido por 3 dias não pode estragar a conta dos outros 40. */
  medianaMin: number | null;
  /** Quantos esperaram mais de 1 hora. */
  maisDeUmaHora: number;
  /** Quantos chamaram e nenhuma pessoa respondeu até agora. */
  semResposta: number;
}

export function medirAtendimento(leads: MensagemDoLead[][]): Atendimento {
  const esperas: number[] = [];
  let conversas = 0;
  let semResposta = 0;
  for (const mensagens of leads) {
    const ordem = [...mensagens].sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime());
    const cliente = ordem.find((m) => m.de === "cliente");
    if (!cliente) continue;
    conversas++;
    const resposta = ordem.find((m) => m.de === "loja" && m.via !== "ia" && m.criadoEm > cliente.criadoEm);
    if (resposta) esperas.push((resposta.criadoEm.getTime() - cliente.criadoEm.getTime()) / 60_000);
    else semResposta++;
  }
  esperas.sort((a, b) => a - b);
  const meio = Math.floor(esperas.length / 2);
  const mediana = esperas.length === 0 ? null : esperas.length % 2 ? esperas[meio] : (esperas[meio - 1] + esperas[meio]) / 2;
  return { conversas, medianaMin: mediana, maisDeUmaHora: esperas.filter((e) => e > 60).length, semResposta };
}

export function emTempo(min: number): string {
  if (min < 1) return "menos de 1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h >= 48 ? `${Math.round(h / 24)} dias` : m ? `${h}h${String(m).padStart(2, "0")}` : `${h}h`;
}
