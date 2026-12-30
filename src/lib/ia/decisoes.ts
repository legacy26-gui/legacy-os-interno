import type { Sugestao, TipoDeSugestao } from "@/lib/inteligencia/sugestoes";

// O que a IA traz pra pessoa decidir. Puro: pega as sugestões que o motor já calcula e diz qual botão cada uma tem.
//
// Só vira "decisão" o que dá pra resolver num toque. O resto (preço diferente, lead caro, carro acima da FIPE) pede conversa ou
// olhar os números, e continua em Estoque e sugestões — misturar os dois faria da tela mais uma lista pra ignorar.

export type AcaoDaDecisao = "pausar" | "anunciar";

const ACAO: Partial<Record<TipoDeSugestao, AcaoDaDecisao>> = {
  "anuncio-de-carro-que-saiu": "pausar",
  "gasto-sem-lead": "pausar",
  "parado-na-cbo": "pausar",
  "novo-sem-anuncio": "anunciar",
  "parado-sem-anuncio": "anunciar",
};

export interface Decisao {
  /** A identidade da decisão: é por ela que "agora não" lembra do que foi adiado. */
  chave: string;
  acao: AcaoDaDecisao;
  sugestao: Sugestao;
}

export function decisoesDas(sugestoes: Sugestao[]): Decisao[] {
  return sugestoes
    .flatMap((s): Decisao[] => {
      const acao = ACAO[s.tipo];
      if (!acao) return [];
      if (acao === "pausar" && s.anuncios.length === 0) return [];
      if (acao === "anunciar" && !s.carro) return [];
      const alvo = s.carro?.id ?? s.anuncios.map((a) => a.adId).sort().join("+");
      return [{ chave: `ia:${s.tipo}:${alvo}`, acao, sugestao: s }];
    })
    // Pausar vem antes de anunciar: é dinheiro saindo agora.
    .sort((a, b) => Number(b.acao === "pausar") - Number(a.acao === "pausar") || a.sugestao.prioridade - b.sugestao.prioridade);
}

export const DIAS_DO_AGORA_NAO = 7;
/** O que o navegador pode mandar como chave. Evita que a tabela de adiados receba texto qualquer. */
export const ehChaveDeDecisao = (c: unknown): c is string => typeof c === "string" && c.length <= 200 && /^ia:[a-z-]+:[\w+-]+$/.test(c);
