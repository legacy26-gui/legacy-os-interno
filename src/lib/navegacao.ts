import {
  BarChart3, BellRing, BookUser, Bot, Car, ClipboardCheck, FileText, Handshake, HeartHandshake,
  Lightbulb, LineChart, ListChecks, Megaphone, Rocket, Settings, Sparkles, Store, Sun, Users, UserPlus, Video, Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Empresa, Role } from "@/generated/prisma/enums";
import { canAccessModule, ehIgor, moduleServesEmpresa, type ModuleKey } from "@/lib/permissions";

// O mapa do sistema: o que existe no menu e no botão "Registrar".
//
// ── Por que por assunto, e não por departamento ──────────────────────────
//
// O menu antigo tinha 17 destinos em pastas chamadas "Operacional" e "RH & Administrativo", e a ficha da loja
// morava em RH. Quem procura uma loja pensa "loja". Agora são no máximo 9 assuntos, e as telas que respondem
// sobre o mesmo assunto aparecem DENTRO dele, só quando ele está aberto.
//
// Nenhuma tela foi apagada nem mudou de endereço.
//
// Menu não é trava: quem protege cada tela é ela mesma (requireModuleAccess) e o proxy.ts.

export interface ItemDoMenu {
  href: string;
  rotulo: string;
  icone: LucideIcon;
  /** null = todo mundo da casa vê. */
  modulo: ModuleKey | null;
  /** Só dono e gerência, mesmo que o módulo abra pro gestor de tráfego. */
  soDirecao?: boolean;
  /** Outros endereços que também acendem este item. */
  tambemEm?: string[];
}

export interface SecaoDoMenu extends ItemDoMenu {
  dentro?: ItemDoMenu[];
}

const SECOES: SecaoDoMenu[] = [
  {
    href: "/hoje", rotulo: "Hoje", icone: Sun, modulo: null,
    dentro: [
      { href: "/meu-dia", rotulo: "Conferir lojas", icone: ClipboardCheck, modulo: "clientes", tambemEm: ["/relatorios/aprovar"] },
      { href: "/alertas", rotulo: "Todos os alertas", icone: BellRing, modulo: null },
      { href: "/dashboard", rotulo: "Números do mês", icone: BarChart3, modulo: null, soDirecao: true },
      { href: "/copiloto", rotulo: "Copiloto", icone: Bot, modulo: "clientes" },
    ],
  },
  {
    href: "/clientes", rotulo: "Lojas", icone: Store, modulo: "clientes",
    dentro: [
      { href: "/controle-vendas", rotulo: "Vendas das lojas", icone: Car, modulo: "gestao-contas", tambemEm: ["/marcar-venda", "/ranking-lojas"] },
      { href: "/inteligencia-comercial", rotulo: "Estoque e sugestões", icone: Lightbulb, modulo: "gestao-contas", soDirecao: true },
      { href: "/gestao-contas", rotulo: "Gestão de contas", icone: BookUser, modulo: "gestao-contas", soDirecao: true },
      { href: "/formularios", rotulo: "Lojas entrando", icone: Rocket, modulo: "formularios" },
      { href: "/contratos", rotulo: "Contratos", icone: FileText, modulo: "contratos" },
    ],
  },
  { href: "/ia-nos-grupos", rotulo: "IA nos grupos", icone: Sparkles, modulo: "gestao-contas" },
  { href: "/relacionamento", rotulo: "Relacionamento", icone: HeartHandshake, modulo: "relacionamento" },
  { href: "/meta-ads", rotulo: "Meta Ads", icone: Megaphone, modulo: "clientes" },
  { href: "/gravacoes", rotulo: "Gravações", icone: Video, modulo: "gravacoes" },
  { href: "/comercial", rotulo: "Comercial", icone: Handshake, modulo: "comercial" },
  { href: "/financeiro", rotulo: "Financeiro", icone: Wallet, modulo: "financeiro" },
  {
    href: "/equipe", rotulo: "Equipe", icone: Users, modulo: "equipe",
    dentro: [
      { href: "/indicadores", rotulo: "Desempenho", icone: LineChart, modulo: "gestao-contas", soDirecao: true },
      { href: "/configuracoes", rotulo: "Configurações", icone: Settings, modulo: "configuracoes" },
    ],
  },
];

export interface QuemNavega {
  role: Role;
  email?: string | null;
  empresa: Empresa;
}

function liberado(item: ItemDoMenu, p: QuemNavega): boolean {
  // O Igor (videomaker) só tem Gravações.
  if (ehIgor(p.email)) return item.modulo === "gravacoes";
  if (item.soDirecao && p.role === "GESTOR_TRAFEGO") return false;
  if (!item.modulo) return true;
  // Duas perguntas: o cargo abre esse módulo, e ele existe na empresa que está aberta?
  return canAccessModule(p.role, item.modulo, p.email) && moduleServesEmpresa(item.modulo, p.empresa);
}

/** O menu desta pessoa, já sem o que ela não abre. */
export function menuDaPessoa(p: QuemNavega): SecaoDoMenu[] {
  return SECOES.flatMap((s) => {
    const dentro = (s.dentro ?? []).filter((i) => liberado(i, p));
    if (liberado(s, p)) return [{ ...s, dentro }];
    // A pessoa não abre a tela principal, mas abre alguma de dentro (ex.: Gerente sem Equipe, com Desempenho):
    // o item de dentro sobe pro menu, em vez de sumir junto com a seção.
    return dentro;
  });
}

export function estaAceso(item: ItemDoMenu, pathname: string): boolean {
  const bate = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (item.tambemEm?.some(bate)) return true;
  return bate(item.href);
}

/** Aceso por si ou por uma tela de dentro: é o que decide se a seção fica aberta. */
export function secaoAberta(s: SecaoDoMenu, pathname: string): boolean {
  return estaAceso(s, pathname) || !!s.dentro?.some((i) => estaAceso(i, pathname));
}

const REGISTROS: ItemDoMenu[] = [
  { href: "/marcar-venda", rotulo: "Venda", icone: Car, modulo: "gestao-contas" },
  { href: "/comercial", rotulo: "Lead", icone: UserPlus, modulo: "comercial" },
  { href: "/clientes/novo", rotulo: "Loja nova", icone: Store, modulo: "clientes", soDirecao: true },
  { href: "/gravacoes", rotulo: "Gravação", icone: Video, modulo: "gravacoes" },
  { href: "/relacionamento/agenda", rotulo: "Visita ou ligação", icone: HeartHandshake, modulo: "relacionamento" },
  { href: "/meu-dia", rotulo: "Tarefa", icone: ListChecks, modulo: "clientes" },
];

export function registrosDaPessoa(p: QuemNavega): ItemDoMenu[] {
  return REGISTROS.filter((i) => liberado(i, p));
}
