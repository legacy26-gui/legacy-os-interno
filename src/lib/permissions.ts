import type { Empresa, Role } from "@/generated/prisma/enums";

export const MODULES = [
  "dashboard",
  "clientes",
  "formularios",
  "financeiro",
  "contratos",
  "comercial",
  "operacoes",
  "trafego",
  "relatorios",
  "equipe",
  "marketing",
  "calendario",
  "suporte",
  "gestao-contas",
  "playbooks",
  "configuracoes",
  "gravacoes",
  "studio",
  "relacionamento",
] as const;

export type ModuleKey = (typeof MODULES)[number];

// Matriz de acesso por módulo. ADMIN sempre tem acesso total.
// Ajuste esta matriz conforme a política de acesso da agência evoluir.
const MODULE_ACCESS: Record<ModuleKey, Role[]> = {
  dashboard: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  clientes: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  formularios: ["ADMIN", "GERENTE"],
  financeiro: ["ADMIN"],
  // Só o dono (Guilherme, 29/12/2026): o contrato traz o valor na lista e no texto.
  contratos: ["ADMIN"],
  comercial: ["ADMIN"],
  operacoes: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  trafego: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  relatorios: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  equipe: ["ADMIN"],
  marketing: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  // Fechado pro Gestor de Tráfego: este calendário mostra mensalidade a
  // vencer de cada cliente, contrato aguardando assinatura, férias da equipe e
  // a agenda de reuniões de todo mundo. É a mesa da direção, não a do dia a
  // dia de quem cuida de campanha.
  calendario: ["ADMIN", "GERENTE"],
  // Desligados por ora, a pedido do Guilherme. Lista de cargos vazia fecha
  // pra todo mundo, inclusive o dono. Nada foi apagado: as telas, as rotas e
  // o que já está gravado continuam de pé, e religar é devolver os cargos
  // nestas duas linhas.
  suporte: [],
  "gestao-contas": ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  playbooks: [],
  configuracoes: ["ADMIN"],
  // Quem lança gravação é a Andrielli, que é Gerente — não o gestor de
  // tráfego. Eu tinha assumido errado quando a tela nasceu.
  gravacoes: ["ADMIN", "GERENTE"],
  // O gestor de tráfego entra: é ele que está com a loja no telefone quando
  // o carro chega, e fazer a arte depender de outra pessoa é o que faz o
  // anúncio sair dois dias depois. A revisão continua sendo da direção.
  studio: ["ADMIN", "GERENTE", "GESTOR_TRAFEGO"],
  // Legacy Relationship: relacionamento, oportunidades e problemas das lojas. Direção + o Brendon (ver ACESSOS_POR_PESSOA).
  relacionamento: ["ADMIN", "GERENTE"],
};

// Quais telas existem em cada empresa.
//
// Esta é uma lista do que É LIBERADO, não do que é bloqueado — e isso é de
// propósito. Com lista de bloqueio, uma tela nova criada amanhã nasceria
// liberada, e bastava alguém esquecer de incluí-la pra vazar dado da agência
// pro sócio do Treinamentos. Com lista de liberação, tela nova nasce fechada:
// o erro possível é "falta uma aba", não "vazou o caixa".
//
// Tudo que não está aqui simplesmente não abre com o Treinamentos na tela.
//
// A agência é a casa inteira: tudo que existe é dela.
const MODULOS_DO_TREINAMENTOS: ModuleKey[] = [
  "dashboard",
  "financeiro",
  "comercial",
  "gravacoes",
];

export function moduleServesEmpresa(module: ModuleKey, empresa: Empresa): boolean {
  if (empresa === "AGENCIA") return true;
  return MODULOS_DO_TREINAMENTOS.includes(module);
}

const ROUTE_MODULE: { prefix: string; module: ModuleKey }[] = [
  // Meu Dia é a rotina de quem cuida de conta de loja: lista os clientes que a
  // pessoa gerencia. Vai junto de "clientes" pra não ficar de fora da
  // conferência de empresa, como ficou até aqui.
  { prefix: "/meu-dia", module: "clientes" },
  { prefix: "/clientes", module: "clientes" },
  // Meta Ads lista loja por loja com o saldo da conta de anúncio. Vai na chave
  // "clientes" porque é a carteira da pessoa que está na tela — quais lojas
  // cada um vê é a regra de carteira (escopoDaCarteira), não esta lista. E
  // como "clientes" não está liberado pro Treinamentos, esta tela fica fora de
  // lá automaticamente.
  { prefix: "/meta-ads", module: "clientes" },
  // O Copiloto responde sobre os mesmos números do Meta Ads, com a mesma
  // trava de carteira. Módulo próprio criaria uma segunda régua pra dizer
  // a mesma coisa — e duas réguas é como se abre buraco.
  { prefix: "/copiloto", module: "clientes" },
  { prefix: "/formularios", module: "formularios" },
  { prefix: "/financeiro", module: "financeiro" },
  { prefix: "/contratos", module: "contratos" },
  { prefix: "/comercial", module: "comercial" },
  { prefix: "/operacoes", module: "operacoes" },
  { prefix: "/trafego", module: "trafego" },
  { prefix: "/relatorios", module: "relatorios" },
  { prefix: "/equipe", module: "equipe" },
  { prefix: "/marketing", module: "marketing" },
  { prefix: "/calendario", module: "calendario" },
  // Gravações tem chave própria (e não a do Calendário) porque o Calendário
  // geral mostra tarefa, contrato e férias da agência: ele não pode abrir pro
  // Treinamentos, mas a gravação pode.
  { prefix: "/gravacoes", module: "gravacoes" },
  { prefix: "/studio", module: "studio" },
  { prefix: "/relacionamento", module: "relacionamento" },
  { prefix: "/suporte", module: "suporte" },
  { prefix: "/gestao-contas", module: "gestao-contas" },
  // O ranking das lojas vive fora de /gestao-contas pra ser uma aba própria no
  // menu, mas quem vê é o mesmo pessoal que lança as vendas.
  { prefix: "/ranking-lojas", module: "gestao-contas" },
  // Indicadores da equipe: a tela ainda confere veTodaACarteira (só dono e gerência), porque o
  // gestor de tráfego tem "gestao-contas" mas não pode ver o placar das colegas.
  { prefix: "/indicadores", module: "gestao-contas" },
  // A Inteligência Comercial (visão geral e estoque lido do site) é da carteira de quem
  // lança as vendas. Ranking e Controle de Vendas, que entram nas abas dela, seguem nos
  // endereços e módulos de sempre.
  { prefix: "/inteligencia-comercial", module: "gestao-contas" },
  // Mesma coisa pro controle de vendas: é a venda da loja, lançada na Gestão
  // de Contas. Como "gestao-contas" não está liberado pro Treinamentos, esta
  // tela fica fora de lá automaticamente.
  { prefix: "/controle-vendas", module: "gestao-contas" },
  // Marcar venda é a mesma venda da Gestão de Contas, por um caminho curto.
  // Quais lojas cada pessoa pode marcar é outra regra, e mora em
  // src/lib/vendas-permitidas.ts — esta aqui só diz quem abre a tela.
  { prefix: "/marcar-venda", module: "gestao-contas" },
  // A tela de destravar uma loja parada. Mesmo módulo: é a mesma gente, e
  // quais lojas cada um abre é a regra de carteira, não esta lista.
  { prefix: "/resolver", module: "gestao-contas" },
  // O que a IA quer fazer, já fez e diria nos grupos. Mesma gente que cuida da conta, com a trava de carteira na consulta.
  // (Cobre também o endereço antigo, /ia-nos-grupos.)
  { prefix: "/ia", module: "gestao-contas" },
  { prefix: "/playbooks", module: "playbooks" },
  { prefix: "/configuracoes", module: "configuracoes" },
];

// Acessos dados a pessoas específicas, independente do cargo. Serve pra quando
// alguém precisa de um módulo que o cargo dela não abre por padrão, sem liberar
// pra todo mundo que tem aquele cargo.
// Andrielli é quem trabalha as fichas dos clientes novos e a operação do dia.
// O e-mail dela já apareceu escrito de mais de um jeito (andriele/andrielli),
// então casamos pelo começo do endereço, dentro do domínio da agência — e NÃO
// só pelo começo: com outro domínio, qualquer um que se cadastrasse como
// "andriel@..." herdaria os acessos dela.
//
// Fica exportado porque os alertas também precisam saber quem ela é, e essa
// regra não pode existir escrita em dois lugares: no dia em que o e-mail dela
// mudar, mexe-se aqui e o sistema inteiro acompanha.
export function ehAndrielli(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.toLowerCase();
  return /^andriel/i.test(e) && e.endsWith("@legacydigital.com");
}

// O Igor (videomaker, gerência): recebe o aviso das gravações do dia pelo WhatsApp e marca "enviei" quando entrega.
// Mesma lógica do e-mail da Andrielli: pelo começo do endereço, dentro do domínio da agência.
// O Brendon: responsável pelo relacionamento (Legacy Relationship). Mesma regra de e-mail das outras pessoas.
export function ehBrendon(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.toLowerCase();
  return /^brend/i.test(e) && e.endsWith("@legacydigital.com");
}

export function ehIgor(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.toLowerCase();
  return /^igor/i.test(e) && e.endsWith("@legacydigital.com");
}

// Hoje está vazia, e isso é bom: toda exceção que existia aqui era pra
// Andrielli, e caiu quando ficou claro que o cargo dela é GERENTE — Gerente já
// abre Formulários e Gravações pela matriz acima. Exceção por pessoa é dívida:
// não aparece em revisão de cargo e envelhece calada.
//
// A estrutura fica de pé pra quando alguém precisar mesmo de um módulo fora do
// cargo — é só acrescentar { quem, modulos }.
const ACESSOS_POR_PESSOA: { quem: (email: string) => boolean; modulos: ModuleKey[] }[] = [
  // O Brendon cuida do relacionamento com as lojas (dezembro/2026): a área dele, qualquer que seja o cargo.
  { quem: (e) => ehBrendon(e), modulos: ["relacionamento"] },
];

export function canAccessModule(role: Role, module: ModuleKey, email?: string | null): boolean {
  // O Igor (videomaker) só vê Gravações — pedido do Guilherme. Vale antes do cargo.
  if (ehIgor(email)) return module === "gravacoes";
  if (MODULE_ACCESS[module].includes(role)) return true;
  if (email && ACESSOS_POR_PESSOA.some((a) => a.quem(email) && a.modulos.includes(module))) return true;
  return false;
}

export function moduleForPath(pathname: string): ModuleKey | null {
  const match = ROUTE_MODULE.find((r) => pathname.startsWith(r.prefix));
  return match?.module ?? null;
}

// Diz se o módulo pode ser liberado pra alguém fora do cargo. O proxy usa isso
// pra não barrar quem tem sessão antiga (sem e-mail no cookie) antes da página
// conferir no banco.
export function moduleHasPersonalGrant(module: ModuleKey): boolean {
  return ACESSOS_POR_PESSOA.some((a) => a.modulos.includes(module));
}

export function canAccessPath(role: Role, pathname: string, email?: string | null): boolean {
  const mod = moduleForPath(pathname);
  if (!mod) return true; // rotas não mapeadas (dashboard, login etc.) são liberadas
  return canAccessModule(role, mod, email);
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrador",
  GERENTE: "Gerente",
  GESTOR_TRAFEGO: "Gestor de Tráfego",
};
