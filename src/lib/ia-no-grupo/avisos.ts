import type { Sugestao, TipoDeSugestao, Troca } from "@/lib/inteligencia/sugestoes";

// A IA que fala no grupo da loja SEM ser chamada: avisa que vai pausar um carro, pede vídeo de outro, pergunta se
// vendeu.
//
// ── Quem decide é a conta, não o modelo ──────────────────────────────────
//
// O motivo de cada mensagem sai das Sugestões (inteligencia/sugestoes.ts), que são regras conferíveis. O texto é
// modelo pronto, sem número inventado: isto vai pro DONO DA LOJA, e mensagem errada em grupo de cliente custa caro.
//
// ── O que ela NÃO fala sozinha ───────────────────────────────────────────
//
// Preço acima da FIPE, lead que não vira venda, lead caro. São conversas que ofendem se vierem de um robô, e que
// precisam de uma pessoa. Continuam só nas Sugestões, pra equipe.
//
// ── Este arquivo não envia nada ──────────────────────────────────────────
//
// É puro: recebe as sugestões e o que já foi dito, devolve a mensagem (ou o motivo de ficar quieta).

export type Assunto = "vai-pausar" | "confirmar-venda" | "confirmar-preco" | "virou-negocio" | "pedir-video";

export const ROTULO_DO_ASSUNTO: Record<Assunto, string> = {
  "vai-pausar": "Avisa que vai pausar",
  "confirmar-venda": "Pergunta se vendeu",
  "confirmar-preco": "Confirma o preço",
  "virou-negocio": "Pergunta se os leads viraram negócio",
  "pedir-video": "Pede um vídeo",
};

/** As travas contra virar robô chato. Mudar aqui muda pra todas as lojas. */
export const TRAVAS = {
  /** No máximo tantas mensagens não pedidas por loja, por dia. */
  porDia: 1,
  /** O mesmo assunto sobre o mesmo carro só volta depois disto. */
  repetirAposDias: 7,
  /** Só em horário de loja (relógio de Brasília), de segunda a sexta. */
  horaInicial: 9,
  horaFinal: 18,
} as const;

const DIA = 86_400_000;
const FUSO = "America/Sao_Paulo";

// A ordem importa: é a mensagem que sai quando há mais de um motivo no dia.
const ASSUNTO_DA_SUGESTAO: Partial<Record<TipoDeSugestao, Assunto>> = {
  "anuncio-de-carro-que-saiu": "confirmar-venda",
  "preco-diferente": "confirmar-preco",
  "gasto-sem-lead": "vai-pausar",
  "parado-na-cbo": "vai-pausar",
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

/** A IA pode puxar assunto agora? Fora do horário de loja, não. */
export function podePuxarAssunto(agora: Date): boolean {
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(agora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  const hora = Number(parte("hour"));
  return !["Sat", "Sun"].includes(parte("weekday")) && hora >= TRAVAS.horaInicial && hora < TRAVAS.horaFinal;
}

/** As opções pro lugar do carro que sai, numeradas pra loja responder com um toque. */
function opcoes(trocas: Troca[]): string {
  const linhas = trocas.map((t, i) => `${i + 1}. *${t.titulo}*: ${t.motivoParaLoja}`).join("\n");
  return trocas.length === 1
    ? `No lugar, sugiro este do site de vocês:\n${linhas}\n\nCom o investimento certo, pode vender rápido. Posso subir?`
    : `Separei ${trocas.length} ${trocas.every((t) => t.parecido) ? "parecidos" : "opções"} do site de vocês, ainda sem anúncio:\n${linhas}\n\nCom o investimento certo, podem vender rápido. Qual eu subo?`;
}

function escrever(assunto: Assunto, carro: string, tipo: TipoDeSugestao, trocas: Troca[]): string {
  const ola = "Oi, pessoal! Aqui é a IA da Legacy.";
  switch (assunto) {
    case "vai-pausar":
      return [
        tipo === "parado-na-cbo"
          ? `${ola} O *${carro}* não engrenou na campanha, então vou tirar ele amanhã de manhã.`
          : `${ola} O anúncio do *${carro}* está gastando e ainda não trouxe contato, então vou pausar amanhã de manhã.`,
        trocas.length > 0
          ? opcoes(trocas)
          : "Tem outro carro que vocês querem anunciar no lugar? Podem mandar o vídeo por aqui.",
        "Se preferirem deixar no ar, é só responder *manter*.",
      ].join("\n\n");
    case "confirmar-venda":
      return `${ola} O *${carro}* saiu do site de vocês, mas o anúncio dele continua no ar.\n\nEle foi vendido? Se sim, respondam *vendido* que eu paro o anúncio e registro a venda.${trocas.length > 0 ? `\n\n${opcoes(trocas)}` : ""}`;
    case "virou-negocio":
      return `${ola} Vi que estão chegando bastantes leads no *${carro}*.\n\nEles estão virando oportunidade de negócio? Se sim, posso aumentar o investimento nesse carro.`;
    case "confirmar-preco":
      return `${ola} O preço do *${carro}* no anúncio está diferente do preço no site.\n\nQual é o certo? Assim que vocês confirmarem, a equipe corrige.`;
    case "pedir-video":
      return tipo === "novo-sem-anuncio"
        ? `${ola} Vi que chegou o *${carro}* no site.\n\nConseguem mandar um vídeo dele? Pode ser de celular mesmo, uns 30 segundos mostrando por fora e por dentro. Com ele, a gente já prepara o anúncio.`
        : `${ola} O *${carro}* já está há um tempo na loja e ainda não tem anúncio.\n\nQuerem que a gente anuncie? Se sim, mandem um vídeo dele, uns 30 segundos mostrando por fora e por dentro.`;
  }
}

/**
 * A mensagem do dia pra uma loja, ou null se é melhor ficar quieta.
 *
 * `sugestoes` são as da loja, e `jaDito` o que a IA já puxou naquele grupo. O horário é outra pergunta
 * (podePuxarAssunto), feita na hora de enviar: a prévia tem que funcionar às dez da noite.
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
      texto: escrever(assunto, s.carro.titulo, s.tipo, s.trocas ?? []),
      motivo: s.detalhe,
    };
  }
  return null;
}
