// O que conversar na visita. Puro: sai dos números da loja, por regra — cada pergunta tem um motivo que dá pra conferir. O
// CS chega sabendo o que perguntar em vez de "e aí, tudo bem?".

export interface LojaDaVisita {
  problemas: string[];
  satisfacao: number | null;
  leads30Dias: number;
  vendas30Dias: number;
  diasSemVenda: number | null;
  paradosSemAnuncio: number;
  diasSemVideo: number | null;
  oportunidades: string[];
}

const MAXIMO = 4;
const DIAS_SEM_VIDEO = 30;
const LEADS_SEM_VENDA = 10;

/** Da conversa mais delicada pra mais leve: problema aberto não pode ser a última coisa a sair na mesa. */
export function pautaDaVisita(l: LojaDaVisita): string[] {
  const p: string[] = [];
  for (const titulo of l.problemas.slice(0, 2)) p.push(`Problema aberto: ${titulo}. Já resolveu para ele?`);
  if (l.satisfacao !== null && l.satisfacao <= 3) p.push(`Na última conversa ele deu nota ${l.satisfacao} de 5. O que mudou?`);
  if (l.leads30Dias >= LEADS_SEM_VENDA && l.vendas30Dias === 0) p.push(`Chegaram ${l.leads30Dias} leads em 30 dias e nenhuma venda foi registrada. Vendeu e não avisou, ou o atendimento travou?`);
  else if (l.diasSemVenda !== null && l.diasSemVenda >= 15) p.push(`Última venda registrada há ${l.diasSemVenda} dias. Vendeu algum carro depois disso?`);
  if (l.paradosSemAnuncio > 0) p.push(`${l.paradosSemAnuncio} ${l.paradosSemAnuncio === 1 ? "carro parado está" : "carros parados estão"} sem anúncio. Qual ele quer girar primeiro?`);
  if (l.diasSemVideo !== null && l.diasSemVideo >= DIAS_SEM_VIDEO) p.push(`Faz ${l.diasSemVideo} dias do último vídeo. Tem carro novo para gravar?`);
  for (const titulo of l.oportunidades.slice(0, 1)) p.push(`Oportunidade em aberto: ${titulo}. Vale retomar?`);
  if (p.length === 0) p.push("Está tudo em ordem nos números. Pergunte o que ele gostaria de melhorar e se conhece outra loja para indicar.");
  return p.slice(0, MAXIMO);
}
