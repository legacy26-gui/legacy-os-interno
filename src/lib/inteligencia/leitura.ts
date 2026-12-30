// Como estão os anúncios de uma loja, em português de gente — sem CPM, CTR nem conversão.
//
// ── A conta por trás ─────────────────────────────────────────────────────
//
// O custo do lead é feito de três coisas, e só três:
//
//   1. quanto a Meta cobra pra mostrar o anúncio       (o tal do CPM)
//   2. de quem viu, quantos se interessaram e clicaram (o tal do CTR)
//   3. de quem clicou, quantos chamaram a loja
//
// Se o lead encareceu, a culpa está numa delas. O sistema compara a semana com as 4 anteriores DA PRÓPRIA LOJA, vê qual
// das três mais pesou e fala dela. Comparar com outra loja não serviria: cada uma tem seu normal.
//
// Quem decide é a conta. Nenhuma frase daqui sai de modelo de IA, então a mesma semana sempre dá a mesma leitura.

export const REGUA_DA_LEITURA = {
  dias: 7,
  diasDeComparacao: 28,
  /** Menos que isto de exibições em qualquer um dos períodos, a conta não quer dizer nada. */
  exibicoesMinimas: 3_000,
  leadsMinimos: 5,
  /** Mudança menor que esta é oscilação normal, não notícia. */
  mudanca: 0.2,
} as const;

export interface Periodo {
  gastoCents: number;
  exibicoes: number;
  cliques: number;
  leads: number;
}

export type Situacao = "piorou" | "melhorou" | "normal" | "sem-dados" | "parou";
export type Causa = "mais-caro-de-mostrar" | "chama-menos-atencao" | "clica-e-nao-chama";

export interface Leitura {
  situacao: Situacao;
  causa: Causa | null;
  /** A frase que a gestora lê primeiro. */
  resumo: string;
  /** O que isso quer dizer, sem termo técnico. */
  explicacao: string;
  oQueFazer: string;
  leads: number;
  gastoCents: number;
  custoCents: number | null;
  /** Os mesmos números numa semana normal da loja. */
  normal: { leads: number; gastoCents: number; custoCents: number | null };
}

const custo = (p: Periodo) => (p.leads > 0 ? p.gastoCents / p.leads : null);

const RUIM: Record<Causa, (loja: string) => Pick<Leitura, "resumo" | "explicacao" | "oQueFazer">> = {
  "chama-menos-atencao": (loja) => ({
    resumo: `Os anúncios da ${loja} não estão chamando tanta atenção.`,
    explicacao: "Eles aparecem para as pessoas, mas menos gente está parando para clicar. Costuma ser vídeo ou foto que o público já cansou de ver.",
    oQueFazer: "Trocar o vídeo ou a foto dos carros que mais gastam. Se já trocou 1 ou 2 vezes, trocar o carro.",
  }),
  "clica-e-nao-chama": (loja) => ({
    resumo: `As pessoas clicam nos anúncios da ${loja}, mas não chamam.`,
    explicacao: "O anúncio desperta interesse, e a pessoa desiste antes de mandar mensagem. Costuma ser preço, informação faltando ou o botão do WhatsApp com problema.",
    oQueFazer: "Clicar no anúncio e testar o WhatsApp. Se estiver funcionando, conferir o preço e o que o texto promete.",
  }),
  "mais-caro-de-mostrar": (loja) => ({
    resumo: `Ficou mais caro para a ${loja} aparecer.`,
    explicacao: "O interesse das pessoas continua parecido. O que subiu foi o preço que a Meta cobra para mostrar, por disputa com outros anunciantes ou público pequeno demais.",
    oQueFazer: "Não trocar o vídeo por causa disso. Acompanhar mais uns dias e, se continuar, abrir mais o público ou a região.",
  }),
};

const BOM: Record<Causa, string> = {
  "chama-menos-atencao": "Mais gente está parando para clicar. Os vídeos e fotos desta semana agradaram.",
  "clica-e-nao-chama": "Quem clica está chamando mais. A oferta e o texto estão convencendo.",
  "mais-caro-de-mostrar": "Ficou mais barato aparecer para as pessoas nesta semana.",
};

export function lerAnuncios(loja: string, semana: Periodo, antes: Periodo): Leitura {
  const semanas = REGUA_DA_LEITURA.diasDeComparacao / REGUA_DA_LEITURA.dias;
  const normal = { leads: Math.round(antes.leads / semanas), gastoCents: Math.round(antes.gastoCents / semanas), custoCents: custo(antes) };
  const base = { causa: null, leads: semana.leads, gastoCents: semana.gastoCents, custoCents: custo(semana), normal };

  if (semana.gastoCents === 0 && antes.gastoCents > 0) {
    return {
      ...base, situacao: "parou",
      resumo: `Os anúncios da ${loja} pararam de rodar.`,
      explicacao: "Não houve nenhum gasto na última semana.",
      oQueFazer: "Conferir o saldo, o pagamento da conta e se os anúncios estão ligados.",
    };
  }
  const pouco = (p: Periodo) => p.exibicoes < REGUA_DA_LEITURA.exibicoesMinimas || p.cliques === 0;
  if (pouco(semana) || pouco(antes) || antes.leads < REGUA_DA_LEITURA.leadsMinimos) {
    return {
      ...base, situacao: "sem-dados",
      resumo: `Ainda não dá para avaliar a ${loja}.`,
      explicacao: "Tem pouco número para comparar. Falar qualquer coisa agora seria chute.",
      oQueFazer: "Esperar mais uns dias.",
    };
  }

  // Meio lead no lugar de zero: semana sem nenhum lead tem que dar "piorou muito", e não divisão por zero.
  const leadsDaSemana = Math.max(semana.leads, 0.5);
  // Quanto cada parte ENCARECEU o lead. Em log porque as três se multiplicam: somadas, dão a mudança inteira do custo.
  const peso: Record<Causa, number> = {
    "mais-caro-de-mostrar": Math.log(semana.gastoCents / semana.exibicoes / (antes.gastoCents / antes.exibicoes)),
    "chama-menos-atencao": Math.log(antes.cliques / antes.exibicoes / (semana.cliques / semana.exibicoes)),
    "clica-e-nao-chama": Math.log(antes.leads / antes.cliques / (leadsDaSemana / semana.cliques)),
  };
  const mudou = Object.values(peso).reduce((s, x) => s + x, 0);
  const causas = (Object.keys(peso) as Causa[]).sort((a, b) => peso[b] - peso[a]);
  const limite = Math.log(1 + REGUA_DA_LEITURA.mudanca);

  if (mudou >= limite) return { ...base, situacao: "piorou", causa: causas[0], ...RUIM[causas[0]](loja) };
  if (mudou <= -limite) {
    const causa = causas[causas.length - 1];
    return {
      ...base, situacao: "melhorou", causa,
      resumo: `Os anúncios da ${loja} estão melhores que o normal.`,
      explicacao: BOM[causa],
      oQueFazer: "Manter. Perguntar para a loja se os leads estão virando negócio, para saber se pode aumentar a verba.",
    };
  }
  // O custo está igual, mas pode ter vindo menos lead só porque gastou menos.
  if (semana.gastoCents < normal.gastoCents * 0.7) {
    return {
      ...base, situacao: "piorou",
      resumo: `A ${loja} está recebendo menos leads porque gastou menos.`,
      explicacao: "O custo por lead continua normal. O problema não é o anúncio, é a verba que não saiu.",
      oQueFazer: "Conferir o saldo e se algum anúncio foi pausado ou reprovado.",
    };
  }
  return {
    ...base, situacao: "normal",
    resumo: `A ${loja} está dentro do normal.`,
    explicacao: "O custo por lead está parecido com o das últimas semanas.",
    oQueFazer: "Nada a mexer agora.",
  };
}
