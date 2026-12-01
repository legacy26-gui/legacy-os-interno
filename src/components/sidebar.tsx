"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bot,
  LayoutDashboard, Users, Wallet, FileText, Target, ListChecks,
  UserCog, CalendarClock, LifeBuoy, Settings,
  Gauge, ClipboardList, BookOpen, ChevronDown, Menu, X, FileBarChart, BarChart3, Waves, ClipboardPen,
  Trophy, Video, Car, Lightbulb, BellRing, TrendingUp, Megaphone, Sparkles,
  PanelLeftClose, PanelLeftOpen, CheckCheck,
} from "lucide-react";
import type { Empresa, Role } from "@/generated/prisma/enums";
import { canAccessModule, ehIgor, moduleServesEmpresa, type ModuleKey } from "@/lib/permissions";
import { EMPRESA_CURTA } from "@/lib/empresa";

type NavLeaf = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  module: ModuleKey | null;
  /** Outros endereços que também acendem este item (telas que vivem dentro dele, com URL própria). */
  tambemAtivoEm?: string[];
};
type NavGroup = { label: string; items: NavLeaf[] };

// Itens soltos no topo, sempre visíveis (sujeitos à permissão do módulo).
const TOP_ITEMS: NavLeaf[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, module: null },
  // Alertas é de todo mundo e não pede módulo: cada um vê só os seus, e o que
  // entra na lista já passou pelas travas de empresa e de acesso (ver
  // src/lib/alertas/destinatarios.ts). Quem não é dono de alerta nenhum abre
  // a tela e encontra ela vazia — que é a verdade, não um erro.
  { href: "/alertas", label: "Alertas", icon: BellRing, module: null },
  { href: "/meu-dia", label: "Meu Dia", icon: ClipboardList, module: "clientes" },
];

// Menu completo (Admin/Gerente), organizado em pastas.
//
// Tela que virou ABA de outra não aparece aqui — e nenhuma foi apagada:
//
//   Operações ............ aba da Gestão de Contas
//   Relatórios ........... aba do Tráfego Pago
//   Análise, DRE, DFC .... abas do Financeiro (que já as tinha)
//
// Duas linhas na lateral pra duas telas que respondem a mesma pergunta é
// menu crescendo pelo organograma, não pelo uso. O caminho continua existindo
// e os endereços antigos seguem abrindo.
const NAV_GROUPS: NavGroup[] = [
  {
    label: "Comercial",
    items: [{ href: "/comercial", label: "Comercial", icon: Target, module: "comercial" }],
  },
  {
    label: "Operacional",
    items: [
      { href: "/gestao-contas", label: "Gestão de Contas", icon: Gauge, module: "gestao-contas" },
      { href: "/marcar-venda", label: "Marcar Venda", icon: Car, module: "gestao-contas" },
      // Uma aba só pro que analisa as lojas: visão geral, estoque lido do site, ranking e
      // controle de vendas (as abas ficam por dentro — ver abas-da-inteligencia.tsx). O
      // Marcar Venda fica de fora de propósito: é tarefa do dia a dia, a um clique.
      {
        href: "/inteligencia-comercial",
        label: "Inteligência Comercial",
        icon: Lightbulb,
        module: "gestao-contas",
        tambemAtivoEm: ["/ranking-lojas", "/controle-vendas"],
      },
      { href: "/meta-ads", label: "Meta Ads", icon: Megaphone, module: "clientes" },
      // Só a direção entra (a tela redireciona quem não vê a casa inteira),
      // e fica junto do Meta Ads porque é sobre os números dele que se
      // decide o que vai pro grupo do cliente.
      { href: "/relatorios/aprovar", label: "Aprovar Relatórios", icon: CheckCheck, module: "gestao-contas" },
      // Quem fez o quê, por função. Só dono e gerência (a tela redireciona o resto), e por isso
      // não entra no menu mínimo do gestor de tráfego.
      { href: "/indicadores", label: "Indicadores da Equipe", icon: BarChart3, module: "gestao-contas" },
      // Logo abaixo do Meta Ads porque é sobre os números dele que se
      // pergunta, e porque quem abre um costuma querer o outro.
      { href: "/copiloto", label: "Copiloto", icon: Bot, module: "clientes" },
      { href: "/calendario", label: "Calendário", icon: CalendarClock, module: "calendario" },
      { href: "/gravacoes", label: "Gravações", icon: Video, module: "gravacoes" },
      // O Studio fica no Operacional e não num grupo próprio: quem usa é a
      // mesma pessoa que já está aqui quando o carro chega na loja.
      { href: "/studio", label: "Legacy Studio", icon: Sparkles, module: "studio" },
    ],
  },
  {
    label: "RH & Administrativo",
    items: [
      { href: "/clientes", label: "Clientes", icon: Users, module: "clientes" },
      { href: "/formularios", label: "Formulários", icon: ClipboardPen, module: "formularios" },
      { href: "/contratos", label: "Contratos", icon: FileText, module: "contratos" },
      { href: "/financeiro", label: "Financeiro", icon: Wallet, module: "financeiro" },
      { href: "/equipe", label: "Equipe", icon: UserCog, module: "equipe" },
    ],
  },
  {
    label: "Sistema",
    items: [{ href: "/configuracoes", label: "Configurações", icon: Settings, module: "configuracoes" }],
  },
];

// Itens fora do menu mínimo que aparecem quando a pessoa tem acesso liberado
// individualmente (ver ACESSOS_POR_PESSOA em lib/permissions).
// Itens fora do menu mínimo que aparecem se alguém tiver acesso liberado
// individualmente (ver ACESSOS_POR_PESSOA em lib/permissions, hoje vazia).
const EXTRA_ITEMS: NavLeaf[] = [
  { href: "/formularios", label: "Formulários", icon: ClipboardPen, module: "formularios" },
  { href: "/gravacoes", label: "Gravações", icon: Video, module: "gravacoes" },
];

// Menu mínimo do Gestor de Tráfego: só o essencial pra trabalhar no dia a dia.
const EMPLOYEE_ITEMS: NavLeaf[] = [
  { href: "/alertas", label: "Alertas", icon: BellRing, module: null },
  { href: "/meu-dia", label: "Meu Dia", icon: ClipboardList, module: "clientes" },
  // Marcar venda entra no menu mínimo: é tarefa do dia a dia de quem cuida de
  // loja, e tinha que estar a um clique. O Controle de Vendas vem junto —
  // agora ele mostra a carteira da própria pessoa, então deixou de ser tela
  // só da direção.
  { href: "/marcar-venda", label: "Marcar Venda", icon: Car, module: "gestao-contas" },
  { href: "/controle-vendas", label: "Controle de Vendas", icon: TrendingUp, module: "gestao-contas" },
  // Saldo da conta de anúncio é trabalho do gestor de tráfego: conta zerada
  // para a campanha dele. Vê só as lojas dele, pela regra de carteira.
  { href: "/meta-ads", label: "Meta Ads", icon: Megaphone, module: "clientes" },
  // O Copiloto estava só no menu completo, ou seja, invisível pra quem mais
  // usaria. "Onde estou perdendo dinheiro" e "qual campanha gasta mais" são
  // perguntas do gestor de tráfego, não da direção — e ele já podia abrir a
  // tela pelo endereço, só não tinha como descobrir que ela existe.
  { href: "/copiloto", label: "Copiloto", icon: Bot, module: "clientes" },
];

function NavLink({ href, label, icon: Icon, active, onClick }: NavLeaf & { active: boolean; onClick: () => void }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      data-menu-link
      // O title só serve quando o menu está recolhido, mas fica sempre: posto
      // por JavaScript "só quando precisa", ele seria mais uma coisa a
      // divergir entre servidor e navegador.
      title={label}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all font-medium text-sm
        ${active ? "bg-accent text-white" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
    >
      <Icon size={17} className="shrink-0" />
      <span data-menu-rotulo>{label}</span>
    </Link>
  );
}

/**
 * O botão de puxar e recolher o menu.
 *
 * Mexe no atributo do <html> e guarda a escolha — a largura em si é do CSS
 * (ver globals.css). Não guarda estado em React de propósito: estado aqui
 * voltaria ao padrão a cada navegação, e o menu abriria sozinho.
 *
 * Só no computador. No celular o menu é gaveta e já tem o botão de abrir.
 */
function PuxarMenu() {
  function alternar() {
    const raiz = document.documentElement;
    const recolhido = raiz.getAttribute("data-menu") === "recolhido";
    if (recolhido) raiz.removeAttribute("data-menu");
    else raiz.setAttribute("data-menu", "recolhido");
    try {
      localStorage.setItem("legacyos-menu", recolhido ? "aberto" : "recolhido");
    } catch {
      // Navegador com armazenamento bloqueado: a escolha vale só nesta visita.
      // Melhor isso do que o botão não funcionar.
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      data-menu-link
      className="hidden md:flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
      aria-label="Abrir ou recolher o menu"
    >
      <span data-menu-fechar className="flex items-center gap-3">
        <PanelLeftClose size={17} className="shrink-0" />
        <span data-menu-rotulo>Recolher menu</span>
      </span>
      <span data-menu-abrir className="flex items-center gap-3">
        <PanelLeftOpen size={17} className="shrink-0" />
      </span>
    </button>
  );
}

export function Sidebar({
  role,
  email,
  empresa,
}: {
  role: Role;
  email?: string;
  empresa: Empresa;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Rotas que têm sub-páginas próprias no menu precisam de match exato, senão
  // o item "pai" acende junto com a sub-página (ex: Financeiro + DRE).
  const EXACT_ONLY = ["/dashboard", "/financeiro"];

  function isActive(href: string, tambemAtivoEm: string[] = []) {
    if (tambemAtivoEm.some((p) => pathname.startsWith(p))) return true;
    return EXACT_ONLY.includes(href) ? pathname === href : pathname.startsWith(href);
  }

  const isEmployee = role === "GESTOR_TRAFEGO";

  // Duas perguntas por item: o cargo abre esse módulo, e esse módulo existe na
  // empresa que está aberta? Gestão de conta de loja, por exemplo, não existe
  // no Treinamentos.
  const liberado = (item: NavLeaf) =>
    ehIgor(email) ? item.module === "gravacoes" :
    !item.module || (canAccessModule(role, item.module, email) && moduleServesEmpresa(item.module, empresa));

  const topItems = TOP_ITEMS.filter((item) => !isEmployee && liberado(item));
  const employeeItems = [
    ...EMPLOYEE_ITEMS.filter(liberado),
    ...EXTRA_ITEMS.filter((item) => item.module && liberado(item)),
  ];
  const groups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(liberado),
  })).filter((g) => g.items.length > 0);

  return (
    <>
      {/* O botão do menu desce junto com o notch, senão fica em cima do relógio
          quando o app está instalado. */}
      <button
        className="fixed top-[calc(0.75rem_+_env(safe-area-inset-top,0px))] left-4 z-50 md:hidden bg-sidebar text-sidebar-foreground p-2 rounded-lg shadow-lg border border-border"
        onClick={() => setOpen(!open)}
        aria-label="Menu"
        type="button"
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>

      {open && <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={() => setOpen(false)} />}

      <aside
        className={`menu-lateral fixed top-0 left-0 h-dvh w-64 bg-sidebar text-sidebar-foreground z-40 flex flex-col border-r border-black/40
          pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]
          transform transition-transform duration-300 md:transition-[width] md:duration-200
          ${open ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 md:sticky md:top-0 md:h-dvh md:flex`}
      >
        <div className="px-6 py-5 border-b border-white/10 flex flex-col min-h-[76px] justify-center overflow-hidden">
          {/* Recolhido, sobra o "L". A marca inteira em 4,5rem viraria
              "LEGAC…" cortado, que fica pior que uma letra só. */}
          <span className="text-white font-black text-lg tracking-tight leading-none whitespace-nowrap">
            L<span data-menu-rotulo>EGACY<span className="text-accent">OS</span></span>
          </span>
          <span
            data-menu-rotulo
            className="text-zinc-500 text-[10px] font-medium tracking-[0.25em] mt-1 whitespace-nowrap"
          >
            {EMPRESA_CURTA[empresa].toUpperCase()}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 flex flex-col gap-0.5">
          {isEmployee
            ? employeeItems.map((item) => (
                <NavLink key={item.href} {...item} active={isActive(item.href, item.tambemAtivoEm)} onClick={() => setOpen(false)} />
              ))
            : (
              <>
                {topItems.map((item) => (
                  <NavLink key={item.href} {...item} active={isActive(item.href, item.tambemAtivoEm)} onClick={() => setOpen(false)} />
                ))}
                <div className="mt-2 flex flex-col gap-0.5">
                  {groups.map((group) => (
                    <NavFolder key={group.label} group={group} isActive={isActive} onNavigate={() => setOpen(false)} />
                  ))}
                </div>
              </>
            )}
        </nav>

        <div className="border-t border-white/10 p-3 flex flex-col gap-2">
          <PuxarMenu />
          <p data-menu-rotulo className="text-zinc-600 text-[10px] text-center">
            Legacy Digital © 2026
          </p>
        </div>
      </aside>
    </>
  );
}

function NavFolder({
  group,
  isActive,
  onNavigate,
}: {
  group: NavGroup;
  isActive: (href: string, tambemAtivoEm?: string[]) => boolean;
  onNavigate: () => void;
}) {
  const hasActiveChild = group.items.some((item) => isActive(item.href, item.tambemAtivoEm));
  const [expanded, setExpanded] = useState(hasActiveChild);

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        data-menu-pasta
        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wide text-zinc-500 hover:text-zinc-300 transition-colors"
      >
        {group.label}
        <ChevronDown size={14} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {/* Escondido por CSS e não removido do HTML.
          Com o menu recolhido não há cabeçalho de pasta pra clicar, então os
          itens têm que aparecer de qualquer jeito — e quem manda nisso é a
          regra de CSS do menu recolhido (globals.css), que não consegue
          mostrar o que o React não desenhou. */}
      <div
        data-menu-itens
        className={`flex-col gap-0.5 mb-1 ${expanded ? "flex" : "hidden"}`}
      >
        {group.items.map((item) => (
          <NavLink key={item.href} {...item} active={isActive(item.href, item.tambemAtivoEm)} onClick={onNavigate} />
        ))}
      </div>
    </div>
  );
}
