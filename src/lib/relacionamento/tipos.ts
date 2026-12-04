// Legacy Relationship — os tipos de registro, os status e como aparecem na tela. Puro (tela e servidor usam o mesmo).

export const TIPOS = {
  visita: { rotulo: "Visita", plural: "Visitas", emoji: "🚗", cor: "indigo", agenda: true },
  ligacao: { rotulo: "Ligação", plural: "Ligações", emoji: "📞", cor: "sky", agenda: true },
  reuniao: { rotulo: "Reunião", plural: "Reuniões", emoji: "🤝", cor: "violet", agenda: true },
  retorno: { rotulo: "Retorno", plural: "Retornos", emoji: "↩️", cor: "teal", agenda: true },
  compromisso: { rotulo: "Compromisso", plural: "Compromissos", emoji: "📌", cor: "amber", agenda: true },
  intervencao: { rotulo: "Intervenção", plural: "Intervenções", emoji: "🛠️", cor: "red", agenda: false },
  oportunidade: { rotulo: "Oportunidade", plural: "Oportunidades", emoji: "💎", cor: "emerald", agenda: false },
  indicacao: { rotulo: "Indicação", plural: "Indicações", emoji: "🎯", cor: "fuchsia", agenda: false },
  acao: { rotulo: "Ação comercial", plural: "Ações comerciais", emoji: "🎪", cor: "orange", agenda: false },
} as const;

export type TipoRel = keyof typeof TIPOS;
export const TIPOS_DA_AGENDA = (Object.keys(TIPOS) as TipoRel[]).filter((t) => TIPOS[t].agenda);
export const ehTipo = (t: string): t is TipoRel => t in TIPOS;

export const STATUS = {
  aberto: { rotulo: "Aberto", agenda: "Agendado" },
  andamento: { rotulo: "Em andamento", agenda: "Em andamento" },
  resolvido: { rotulo: "Resolvido", agenda: "Feito" },
  cancelado: { rotulo: "Cancelado", agenda: "Cancelado" },
} as const;
export type StatusRel = keyof typeof STATUS;

export const PRIORIDADES = {
  alta: { rotulo: "Alta", cor: "bg-red-500/15 text-red-600 dark:text-red-400" },
  media: { rotulo: "Média", cor: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  baixa: { rotulo: "Baixa", cor: "bg-zinc-500/15 text-foreground-muted" },
} as const;
export type PrioridadeRel = keyof typeof PRIORIDADES;

/** Rótulos do funil de cada tipo (o que "aberto/andamento/resolvido" quer dizer ali). */
export const COLUNAS: Partial<Record<TipoRel, Record<"aberto" | "andamento" | "resolvido", string>>> = {
  intervencao: { aberto: "A resolver", andamento: "Em solução", resolvido: "Resolvido e validado" },
  oportunidade: { aberto: "Identificada", andamento: "Com o Guilherme / negociando", resolvido: "Fechada" },
  indicacao: { aberto: "Nova", andamento: "Com o comercial", resolvido: "Virou cliente" },
  acao: { aberto: "Planejada", andamento: "Acontecendo", resolvido: "Concluída" },
};

/** Os campos próprios de cada tipo, guardados em `dados`. */
export interface DadosRel {
  pessoas?: string;
  problemas?: string;
  oportunidades?: string;
  indicacoes?: string;
  compromissos?: string;
  proximasAcoes?: string;
  resumo?: string;
  plano?: string;
  validadoComCliente?: boolean;
  potencial?: "alto" | "medio" | "baixo";
  valorEstimado?: string;
  categoria?: string;
  /** Indicação: a loja indicada. */
  lojaIndicada?: string;
  dono?: string;
  telefone?: string;
  cidade?: string;
  /** Satisfação do cliente na visita/ligação (1 a 5). */
  satisfacao?: number;
  resultado?: string;
}

export const CATEGORIAS_DE_OPORTUNIDADE = ["Novo serviço", "Expansão de contrato", "Nova unidade", "IA", "Outro"];
