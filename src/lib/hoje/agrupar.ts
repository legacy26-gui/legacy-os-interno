import type { Alerta, NivelDeAlerta, TipoDeAlerta } from "@/lib/alertas/tipos";

// Junta os alertas por assunto: "3 lojas sem verba" em vez de três cartões iguais.
//
// ── Por que juntar ───────────────────────────────────────────────────────
//
// A lista antiga mostrava um cartão por problema, todos vermelhos. Com 35 na tela, nenhum era urgente: não dava
// pra ver que 20 eram a mesma coisa (relatório não enviado) e que os 7 que param anúncio hoje estavam no meio.
//
// Arquivo puro (não busca nada): recebe os alertas, já filtrados pra quem está olhando, e devolve os grupos.

export interface ItemDoGrupo {
  chave: string;
  titulo: string;
  detalhe: string | null;
  link: string;
}

export interface GrupoDeHoje {
  id: string;
  titulo: string;
  porque: string;
  nivel: NivelDeAlerta;
  itens: ItemDoGrupo[];
}

/** O que vem primeiro quando a gravidade empata: o que perde dinheiro HOJE antes do que pode esperar a tarde. */
const ORDEM: Record<TipoDeAlerta, number> = {
  "whatsapp-desconectado": 0,
  "sem-verba": 1,
  "venda-parada": 2,
  "gravacao-atrasada": 3,
  "implantacao-parada": 4,
  "mensalidade-vencida": 5,
  "relatorio-nao-enviado": 6,
  "reuniao-marcada": 7,
};

const FRASES: Record<TipoDeAlerta, { um: string; varios: string; porque: string }> = {
  "whatsapp-desconectado": { um: "WhatsApp do robô fora do ar", varios: "números de WhatsApp fora do ar", porque: "Sem ele, nenhum aviso nem relatório sai" },
  "sem-verba": { um: "loja sem verba no anúncio", varios: "lojas sem verba no anúncio", porque: "O anúncio para quando o saldo acaba" },
  "venda-parada": { um: "loja sem vender", varios: "lojas sem vender", porque: "Vale ligar e entender o que travou" },
  "gravacao-atrasada": { um: "gravação atrasada", varios: "gravações atrasadas", porque: "O prazo de entrega já passou" },
  "implantacao-parada": { um: "loja nova parada na entrada", varios: "lojas novas paradas na entrada", porque: "Falta etapa para a campanha ir ao ar" },
  "mensalidade-vencida": { um: "mensalidade vencida", varios: "mensalidades vencidas", porque: "Passou do dia do pagamento" },
  "relatorio-nao-enviado": { um: "relatório para enviar", varios: "relatórios para enviar", porque: "A loja ainda não recebeu o desta semana" },
  "reuniao-marcada": { um: "reunião marcada", varios: "reuniões marcadas", porque: "Combinadas no comercial" },
};

export function agruparAlertas(alertas: Alerta[]): GrupoDeHoje[] {
  const porTipo = new Map<TipoDeAlerta, Alerta[]>();
  for (const a of alertas) porTipo.set(a.tipo, [...(porTipo.get(a.tipo) ?? []), a]);

  return [...porTipo.entries()]
    .map(([tipo, lista]) => {
      const frase = FRASES[tipo];
      // O robô fora do ar é uma coisa só: "1 WhatsApp do robô fora do ar" soaria estranho.
      const titulo = lista.length === 1 && tipo === "whatsapp-desconectado" ? frase.um : `${lista.length} ${lista.length === 1 ? frase.um : frase.varios}`;
      const nivel = Math.max(...lista.map((a) => a.nivel)) as NivelDeAlerta;
      const itens = [...lista]
        .sort((a, b) => b.nivel - a.nivel || b.dias - a.dias || a.titulo.localeCompare(b.titulo))
        .map(({ chave, titulo, detalhe, link }) => ({ chave, titulo, detalhe, link }));
      return { tipo, grupo: { id: tipo, titulo, porque: frase.porque, nivel, itens } };
    })
    .sort((a, b) => b.grupo.nivel - a.grupo.nivel || ORDEM[a.tipo] - ORDEM[b.tipo])
    .map(({ grupo }) => grupo);
}
