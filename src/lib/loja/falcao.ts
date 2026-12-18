import "server-only";

import { prisma } from "@/lib/prisma";

// FALCÃO — a IA que ajuda o dono da loja. Aqui: os números do estoque, todos calculados do que o sistema já lê do site
// da loja (EstoqueCarro: quando o carro entrou, quando saiu da lista, preço, FIPE e histórico de preço). Nada inventado:
// o que não tem dado não aparece.
//
// "Saiu do estoque" = o carro sumiu do site da loja. Quase sempre é venda, mas pode ser carro retirado — por isso o
// painel fala em "saídas", e as vendas marcadas no sistema aparecem à parte.

const DIA = 86_400_000;
export const PARADO_DIAS = 60;

export interface CarroDoFalcao {
  id: string;
  titulo: string;
  modelo: string;
  ano: number | null;
  km: number | null;
  foto: string | null;
  url: string;
  precoCents: number | null;
  fipeCents: number | null;
  /** Diferença pra FIPE em % (positivo = acima). */
  vsFipe: number | null;
  dias: number;
  baixouPreco: boolean;
  /** A FIPE caiu desde a anterior: em % (positivo = caiu) e o valor de antes. */
  quedaFipe: number | null;
  fipeAntesCents: number | null;
  estrategia: { tom: "urgente" | "atencao" | "ok" | "destaque"; texto: string } | null;
}

export async function painelDoFalcao(clientId: string, agora = new Date()) {
  const desde180 = new Date(agora.getTime() - 180 * DIA);
  const [ativos, saidas, vendas] = await Promise.all([
    prisma.estoqueCarro.findMany({
      where: { clientId, sumiuEm: null },
      select: { id: true, titulo: true, marca: true, modelo: true, anoModelo: true, km: true, foto: true, url: true, precoCents: true, fipeCents: true, primeiraVezEm: true, precos: { select: { precoCents: true }, orderBy: { vistoEm: "asc" }, take: 1 }, fipes: { select: { fipeCents: true, vistoEm: true }, orderBy: { vistoEm: "desc" }, take: 2 } },
    }),
    prisma.estoqueCarro.findMany({
      where: { clientId, sumiuEm: { gte: desde180 } },
      select: { titulo: true, marca: true, modelo: true, anoModelo: true, precoCents: true, primeiraVezEm: true, sumiuEm: true },
    }),
    prisma.clientSale.findMany({ where: { clientId, soldAt: { gte: new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1)) } }, select: { value: true } }),
  ]);

  const nomeModelo = (c: { marca: string | null; modelo: string | null; titulo: string }) =>
    [c.marca, c.modelo].filter(Boolean).join(" ").trim() || c.titulo.split(" ").slice(0, 2).join(" ");

  // Saídas: tempo até sair (giro) e o que mais sai.
  const diasAteSair = saidas.map((s) => Math.max(0, Math.round((s.sumiuEm!.getTime() - s.primeiraVezEm.getTime()) / DIA)));
  const giroMedio = diasAteSair.length ? Math.round(diasAteSair.reduce((a, b) => a + b, 0) / diasAteSair.length) : null;
  const saidas30 = saidas.filter((s) => s.sumiuEm!.getTime() >= agora.getTime() - 30 * DIA).length;
  const porModelo = new Map<string, { n: number; dias: number[] }>();
  saidas.forEach((s, i) => {
    const k = nomeModelo(s);
    const m = porModelo.get(k) ?? { n: 0, dias: [] };
    m.n++;
    m.dias.push(diasAteSair[i]);
    porModelo.set(k, m);
  });
  const maisVendidos = [...porModelo.entries()]
    .map(([modelo, m]) => ({ modelo, saidas: m.n, diasMedio: Math.round(m.dias.reduce((a, b) => a + b, 0) / m.n) }))
    .sort((a, b) => b.saidas - a.saidas || a.diasMedio - b.diasMedio)
    .slice(0, 8);
  const giroDoModelo = new Map(maisVendidos.map((m) => [m.modelo, m]));

  // Faixa de preço que mais sai.
  const faixas = [[0, 50_000], [50_000, 80_000], [80_000, 120_000], [120_000, 180_000], [180_000, Infinity]] as const;
  const porFaixa = faixas.map(([a, b]) => ({ rotulo: b === Infinity ? `acima de R$ ${a / 1000} mil` : `R$ ${a / 1000}–${b / 1000} mil`, n: saidas.filter((s) => s.precoCents != null && s.precoCents / 100 >= a && s.precoCents / 100 < b).length }));
  const faixaTop = porFaixa.sort((a, b) => b.n - a.n)[0];

  // O estoque de hoje, carro a carro, com a estratégia sugerida.
  const carros: CarroDoFalcao[] = ativos.map((c) => {
    const dias = Math.max(0, Math.floor((agora.getTime() - c.primeiraVezEm.getTime()) / DIA));
    const vsFipe = c.precoCents && c.fipeCents ? Math.round(((c.precoCents - c.fipeCents) / c.fipeCents) * 1000) / 10 : null;
    const primeiro = c.precos[0]?.precoCents ?? null;
    const baixouPreco = !!(primeiro && c.precoCents && c.precoCents < primeiro);
    const modelo = nomeModelo(c);
    // FIPE caiu: a última do histórico contra a anterior (só conta queda nos últimos 45 dias, pra o alerta ser novidade).
    const [ult, ant] = c.fipes;
    const quedaFipe = ult && ant && ant.fipeCents > ult.fipeCents && agora.getTime() - ult.vistoEm.getTime() < 45 * DIA ? Math.round(((ant.fipeCents - ult.fipeCents) / ant.fipeCents) * 1000) / 10 : null;
    const gira = giroDoModelo.get(modelo);
    let estrategia: CarroDoFalcao["estrategia"] = null;
    if (dias >= 90 && vsFipe !== null && vsFipe > 0) estrategia = { tom: "urgente", texto: `Parado há ${dias} dias e ${vsFipe}% acima da FIPE: aproximar o preço da FIPE (${reais(c.fipeCents!)}) e subir anúncio novo.` };
    else if (dias >= 90) estrategia = { tom: "urgente", texto: `Parado há ${dias} dias: condição especial (bônus na troca, entrada facilitada), vídeo novo e anúncio dedicado.` };
    else if (dias >= PARADO_DIAS) estrategia = { tom: "atencao", texto: `${dias} dias em estoque: gravar vídeo, trocar a foto de capa e colocar num conjunto próprio no tráfego.` };
    else if (quedaFipe !== null && quedaFipe >= 1) estrategia = { tom: "atencao", texto: `📉 A FIPE caiu ${quedaFipe}% (de ${reais(ant!.fipeCents)} pra ${reais(ult!.fipeCents)})${vsFipe !== null && vsFipe > 0 ? `: o preço agora está ${vsFipe}% acima — ajustar antes que o cliente compare` : ": o mercado vai pagar menos, girar logo"}.` };
    else if (vsFipe !== null && vsFipe >= 10) estrategia = { tom: "atencao", texto: `${vsFipe}% acima da FIPE: conferir se o preço está competitivo antes de ele envelhecer.` };
    else if (gira && gira.diasMedio <= 30 && gira.saidas >= 2) estrategia = { tom: "destaque", texto: `${modelo} sai rápido aqui (média de ${gira.diasMedio} dias): destaque nos anúncios — é carro que vende.` };
    return { id: c.id, titulo: c.titulo, modelo, ano: c.anoModelo, km: c.km, foto: c.foto, url: c.url, precoCents: c.precoCents, fipeCents: c.fipeCents, vsFipe, dias, baixouPreco, quedaFipe, fipeAntesCents: quedaFipe !== null ? ant!.fipeCents : null, estrategia };
  });
  carros.sort((a, b) => b.dias - a.dias);

  const comPreco = carros.filter((c) => c.precoCents);
  return {
    estoque: carros.length,
    valorEstoqueCents: comPreco.reduce((s, c) => s + (c.precoCents ?? 0), 0),
    ticketMedioCents: comPreco.length ? Math.round(comPreco.reduce((s, c) => s + (c.precoCents ?? 0), 0) / comPreco.length) : null,
    diasMedioEmEstoque: carros.length ? Math.round(carros.reduce((s, c) => s + c.dias, 0) / carros.length) : null,
    giroMedio,
    saidas30,
    /** Quantos meses o estoque de hoje leva pra girar, no ritmo dos últimos 30 dias. */
    coberturaMeses: saidas30 ? Math.round((carros.length / saidas30) * 10) / 10 : null,
    parados: carros.filter((c) => c.dias >= PARADO_DIAS),
    maisAntigo: carros[0] ?? null,
    acimaFipe: carros.filter((c) => c.vsFipe !== null && c.vsFipe > 0).sort((a, b) => (b.vsFipe ?? 0) - (a.vsFipe ?? 0)),
    semFipe: carros.filter((c) => c.fipeCents === null).length,
    fipeCaiu: carros.filter((c) => c.quedaFipe !== null).sort((a, b) => (b.quedaFipe ?? 0) - (a.quedaFipe ?? 0)),
    maisVendidos,
    faixaTop: faixaTop?.n ? faixaTop : null,
    vendasNoMes: vendas.length,
    vendidoNoMesCents: Math.round(vendas.reduce((s, v) => s + Number(v.value), 0) * 100),
    carros,
  };
}

export const reais = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
