import type { painelDoFalcao } from "./falcao";
import { reais } from "./falcao";

// O RECADO DO FALCÃO: elogia, dá puxão de orelha e cobra — no jeito de falar de quem conhece a loja, simples e sem
// formalidade. Regra da casa: NUNCA põe a culpa na agência/no tráfego; o tráfego é a parte que traz gente, o resto é a loja.
// Feito por regra (não por IA): sai na hora, sem custo, e sempre com o número que justifica.

export interface Recado { tipo: "elogio" | "puxao" | "dica"; titulo: string; texto: string }
type Painel = Awaited<ReturnType<typeof painelDoFalcao>>;

export function recadosDoFalcao(p: Painel, ehDono: boolean): Recado[] {
  const r: Recado[] = [];
  const conv = p.leadsMes ? (p.vendasNoMes / p.leadsMes) * 100 : null;
  const retorno = p.investimentoMesCents && p.vendidoNoMesCents ? Math.round(p.vendidoNoMesCents / p.investimentoMesCents) : null;

  // Atendimento (lead → venda)
  if (p.leadsMes >= 40 && conv !== null && conv < 3) {
    r.push({ tipo: "puxao", titulo: "Tá entrando gente, tá faltando fechar", texto: `${p.leadsMes} pessoas chamaram esse mês e ${p.vendasNoMes === 0 ? "nenhuma virou venda marcada" : `só ${p.vendasNoMes} ${p.vendasNoMes === 1 ? "virou venda" : "viraram venda"}`}. Cliente tem, o gargalo tá depois do "oi": responde em até 5 minutos, manda vídeo do carro, chama pra vir na loja e volta em quem sumiu. E se teve venda que não foi marcada, marca aí que a conta fecha certinho.` });
  } else if (p.leadsMes >= 20 && conv !== null && conv >= 5) {
    r.push({ tipo: "elogio", titulo: "Atendimento afiado", texto: `${conv.toFixed(1).replace(".", ",")}% de quem chamou comprou. Isso é time que sabe fechar — continua assim.` });
  }
  if (ehDono && retorno && retorno >= 10) r.push({ tipo: "elogio", titulo: "Anúncio tá pagando bonito", texto: `Cada R$ 1 que foi pro anúncio voltou R$ ${retorno} em venda${p.investimentoMesCents ? ` (${reais(p.investimentoMesCents)} investidos)` : ""}. Dá pra acelerar: mais verba nos carros que giram rápido.` });
  if (p.saidas30 > 0 && p.vendasNoMes === 0 && p.leadsMes > 0) r.push({ tipo: "dica", titulo: "Marca as vendas", texto: `Saíram ${p.saidas30} carros nos últimos 30 dias, mas nenhuma venda foi marcada como vinda do anúncio. Marca pra gente saber o que o tráfego tá trazendo de verdade.` });

  // Estoque
  if (p.giroMedio !== null && p.giroMedio <= 20 && p.saidas30 >= 5) r.push({ tipo: "elogio", titulo: "Carro aqui não esquenta banco", texto: `Giro médio de ${p.giroMedio} dias. Isso é ritmo de loja grande, parabéns.` });
  if (p.estoque > 0 && p.saidas30 >= p.estoque) r.push({ tipo: "dica", titulo: "Vendendo mais rápido do que repõe", texto: `Saiu ${p.saidas30} carro em 30 dias e tem ${p.estoque} no pátio. Hora de ir pra rua comprar${p.maisVendidos.length ? ` — foco em ${p.maisVendidos.slice(0, 3).map((m) => m.modelo).join(", ")}, que é o que sai aqui` : ""}.` });
  if (p.estoque > 0 && p.acimaFipe.length >= Math.max(5, p.estoque * 0.4)) r.push({ tipo: "puxao", titulo: "Preço esticado demais", texto: `${p.acimaFipe.length} de ${p.estoque} carros estão acima da FIPE. O cliente pesquisa antes de chamar, e preço alto espanta lead. Começa revisando os 5 mais acima: ${p.acimaFipe.slice(0, 3).map((c) => c.titulo.split(" ").slice(0, 3).join(" ")).join(", ")}…` });
  if (p.parados.length >= 3) r.push({ tipo: "puxao", titulo: "Tem carro criando raiz", texto: `${p.parados.length} carros parados há mais de 60 dias. Cada semana parado é dinheiro empatado — olha a estratégia de cada um aqui embaixo.` });
  else if (p.estoque >= 10 && p.parados.length === 0) r.push({ tipo: "elogio", titulo: "Nenhum carro encalhado", texto: `Nenhum carro passou de 60 dias. Estoque girando redondo.` });
  if (p.fipeCaiu.length) r.push({ tipo: "puxao", titulo: "A FIPE caiu", texto: `${p.fipeCaiu.length} carro(s) tiveram a FIPE reduzida. Ajusta antes que o cliente compare e ache caro.` });

  const peso = { puxao: 0, dica: 1, elogio: 2 } as const;
  return r.sort((a, b) => peso[a.tipo] - peso[b.tipo]).slice(0, 4);
}
