import type { Role } from "@/generated/prisma/enums";
import { canAccessModule, type ModuleKey } from "@/lib/permissions";

// As abas da página da loja (/clientes/[id]?aba=…), e quem vê cada uma.
//
// A aba vai no endereço, e não num estado do navegador: dá pra mandar o link da aba certa, voltar funciona, e só os dados da aba
// aberta são buscados.

export const ABAS_DA_LOJA = {
  resumo: { rotulo: "Resumo", modulo: "clientes" },
  anuncios: { rotulo: "Anúncios", modulo: "clientes" },
  estoque: { rotulo: "Estoque", modulo: "clientes" },
  rotina: { rotulo: "Vendas e rotina", modulo: "gestao-contas" },
  relacionamento: { rotulo: "Relacionamento", modulo: "relacionamento" },
  cadastro: { rotulo: "Cadastro", modulo: "clientes" },
} as const satisfies Record<string, { rotulo: string; modulo: ModuleKey }>;

export type AbaDaLoja = keyof typeof ABAS_DA_LOJA;

export function abasDaPessoa(p: { role: Role; email?: string | null }): AbaDaLoja[] {
  return (Object.keys(ABAS_DA_LOJA) as AbaDaLoja[]).filter((a) => canAccessModule(p.role, ABAS_DA_LOJA[a].modulo, p.email));
}

/** A aba pedida, se existir e a pessoa puder ver. Senão, o Resumo. */
export function abaPedida(texto: string | undefined, liberadas: AbaDaLoja[]): AbaDaLoja {
  return liberadas.find((a) => a === texto) ?? "resumo";
}

export function enderecoDaLoja(id: string, aba: AbaDaLoja = "resumo", mes?: string): string {
  const q = new URLSearchParams();
  if (aba !== "resumo") q.set("aba", aba);
  if (mes) q.set("month", mes);
  const texto = q.toString();
  return `/clientes/${id}${texto ? `?${texto}` : ""}`;
}
