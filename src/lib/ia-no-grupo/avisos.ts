import type { Sugestao, TipoDeSugestao, Troca } from "@/lib/inteligencia/sugestoes";

// A mensagem que a GESTORA manda no grupo da loja: propõe trocar um carro, pede vídeo de outro, pergunta se vendeu.
//
// ── Quem fala é a equipe ─────────────────────────────────────────────────
//
// O sistema percebe e escreve o rascunho; a gestora lê, ajusta e envia (decisão do Guilherme, 30/12/2026). Por isso o
// texto é na voz dela, e não existe envio automático aqui.
//
// ── Quem decide é a conta, não o modelo ──────────────────────────────────
//
// O motivo de cada mensagem sai das Sugestões (inteligencia/sugestoes.ts), que são regras conferíveis. O texto é
// modelo pronto, sem número inventado: isto vai pro DONO DA LOJA.
//
// ── O que fica só entre a equipe ─────────────────────────────────────────
//
// Preço acima da FIPE, lead que não vira venda, lead caro: pedem conversa com jeito, não mensagem pronta.

export type Assunto = "vai-pausar" | "confirmar-venda" | "confirmar-preco" | "virou-negocio" | "pedir-video";

export const ROTULO_DO_ASSUNTO: Record<Assunto, string> = {
  "vai-pausar": "Propor a troca",
  "confirmar-venda": "Perguntar se vendeu",
  "confirmar-preco": "Confirmar o preço",
  "virou-negocio": "Perguntar se os leads viraram negócio",
  "pedir-video": "Pedir um vídeo",
};

/** Pra não encher o grupo da loja. Mudar aqui muda pra todas. */
export const TRAVAS = {
  /** No máximo tantas mensagens sugeridas por loja, por dia. */
  porDia: 1,
  /** O mesmo assunto sobre o mesmo carro só volta depois disto. */
  repetirAposDias: 7,
} as const;

const DIA = 86_400_000;
const FUSO = "America/Sao_Paulo";

// A ordem importa: é a mensagem que sai quando há mais de um motivo no dia.
const ASSUNTO_DA_SUGESTAO: Partial<Record<TipoDeSugestao, Assunto>> = {
  "anuncio-de-carro-que-saiu": "confirmar-venda",
  "preco-diferente": "confirmar-preco",
  "gasto-sem-lead": "vai-pausar",
  "parado-na-cbo": "vai-pausar",
  "muito-tempo-no-ar": "vai-pausar",
  "indo-bem": "virou-negocio",
  "novo-sem-anuncio": "pedir-video",
  "parado-sem-anuncio": "pedir-video",
};

export interface JaDito {
  assunto: Assunto;
  carroId: string;
  em: Date;
}

export interface AvisoNoGrupo {
  lojaId: string;
  loja: string;
  assunto: Assunto;
  carroId: string;
  texto: string;
  /** O porquê, com os números — pra equipe conferir, não vai pro grupo. */
  motivo: string;
}

const diaEmBrasilia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: FUSO });

/** As opções pro lugar do carro que sai, numeradas pra loja responder só com o número. */
function opcoes(trocas: Troca[]): string {
  const linhas = trocas.map((t, i) => `${i + 1}. *${t.titulo}*: ${t.motivoParaLoja}`).join("\n");
  if (trocas.length === 1) {
    return `Pra colocar no lugar, pensei no *${trocas[0].titulo}*: ${trocas[0].motivoParaLoja}.\n\nCom o investimento certo, pode vender rápido. Posso subir?`;
  }
  return `Separei ${trocas.length} ${trocas.every((t) => t.parecido) ? "parecidos" : "opções"} do site de vocês, ainda sem anúncio:\n${linhas}\n\nCom o investimento certo, podem vender rápido. Qual a gente sobe?`;
}

function escrever(assunto: Assunto, s: Sugestao & { carro: NonNullable<Sugestao["carro"]> }): string {
  const carro = s.carro.titulo;
  const trocas = s.trocas ?? [];
  switch (assunto) {
    case "vai-pausar": {
      const abertura =
        s.tipo === "muito-tempo-no-ar"
          ? `Pessoal, o *${carro}* já está anunciado há ${s.diasNoAr} dias. Acho que vale a gente trocar por outro.`
          : s.tipo === "parado-na-cbo"
            ? `Pessoal, o *${carro}* não engrenou nos anúncios. Quero trocar por outro carro.`
            : `Pessoal, o anúncio do *${carro}* não está trazendo contato. Quero trocar por outro carro.`;
      return `${abertura}\n\n${trocas.length > 0 ? opcoes(trocas) : "Qual carro vocês querem colocar no lugar? Podem mandar o vídeo por aqui."}`;
    }
    case "confirmar-venda":
      return `Pessoal, vi que o *${carro}* saiu do site. Ele foi vendido? Se sim, já tiro o anúncio do ar.${trocas.length > 0 ? `\n\n${opcoes(trocas)}` : ""}`;
    case "virou-negocio":
      return `Pessoal, vi que estão chegando bastantes leads no *${carro}*. Eles estão virando oportunidade de negócio?\n\nSe sim, posso aumentar o investimento nesse carro.`;
    case "confirmar-preco":
      return `Pessoal, o preço do *${carro}* no anúncio está diferente do preço no site. Qual é o certo? Assim que confirmarem, eu corrijo.`;
    case "pedir-video":
      return s.tipo === "novo-sem-anuncio"
        ? `Pessoal, vi que chegou o *${carro}*. Conseguem mandar um vídeo dele? Pode ser de celular mesmo, uns 30 segundos mostrando por fora e por dentro. Com ele, já preparo o anúncio.`
        : `Pessoal, o *${carro}* já está há um tempo na loja e ainda não tem anúncio. Querem que a gente anuncie? Se sim, mandem um vídeo dele, uns 30 segundos mostrando por fora e por dentro.`;
  }
}

/**
 * A mensagem do dia pra uma loja, ou null se é melhor ficar quieta.
 *
 * `sugestoes` são as da loja, e `jaDito` o que já foi falado naquele grupo.
 */
export function avisoDoDia(sugestoes: Sugestao[], jaDito: JaDito[], agora: Date): AvisoNoGrupo | null {
  const hoje = diaEmBrasilia(agora);
  if (jaDito.filter((d) => diaEmBrasilia(d.em) === hoje).length >= TRAVAS.porDia) return null;

  const repetido = (assunto: Assunto, carroId: string) =>
    jaDito.some((d) => d.assunto === assunto && d.carroId === carroId && agora.getTime() - d.em.getTime() < TRAVAS.repetirAposDias * DIA);

  const candidatas = [...sugestoes].sort((a, b) => a.prioridade - b.prioridade);
  for (const s of candidatas) {
    const assunto = ASSUNTO_DA_SUGESTAO[s.tipo];
    if (!assunto || !s.carro || repetido(assunto, s.carro.id)) continue;
    return {
      lojaId: s.lojaId,
      loja: s.loja,
      assunto,
      carroId: s.carro.id,
      texto: escrever(assunto, { ...s, carro: s.carro }),
      motivo: s.detalhe,
    };
  }
  return null;
}
