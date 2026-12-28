"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { LogoLegacy } from "@/components/logo-legacy";
import { EMPRESA_CURTA } from "@/lib/empresa";
import { estaAceso, menuDaPessoa, secaoAberta, type ItemDoMenu, type QuemNavega } from "@/lib/navegacao";

// O menu lateral. O que aparece e pra quem está em src/lib/navegacao.ts; aqui é só o desenho.

function LinkDoMenu({ item, aceso, menor = false, aoClicar }: { item: ItemDoMenu; aceso: boolean; menor?: boolean; aoClicar: () => void }) {
  const Icone = item.icone;
  return (
    <Link
      href={item.href}
      onClick={aoClicar}
      data-menu-link
      aria-current={aceso ? "page" : undefined}
      // O title só serve quando o menu está recolhido, mas fica sempre: posto por JavaScript "só quando
      // precisa", ele seria mais uma coisa a divergir entre servidor e navegador.
      title={item.rotulo}
      className={`flex items-center gap-3 rounded-xl transition-colors ${menor ? "min-h-9 pl-11 pr-3 text-[13px]" : "min-h-11 px-3 text-sm"} ${
        aceso
          ? menor
            ? "font-semibold text-foreground bg-surface-muted"
            : "font-semibold bg-accent text-accent-foreground"
          : "font-medium text-sidebar-foreground hover:bg-surface-muted"
      }`}
    >
      {!menor && <Icone size={18} className="shrink-0" />}
      <span data-menu-rotulo className="truncate">{item.rotulo}</span>
    </Link>
  );
}

/**
 * O botão de puxar e recolher o menu.
 *
 * Mexe no atributo do <html> e guarda a escolha — a largura em si é do CSS (ver globals.css). Não guarda estado
 * em React de propósito: estado aqui voltaria ao padrão a cada navegação, e o menu abriria sozinho.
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
    }
  }

  return (
    <button
      type="button"
      onClick={alternar}
      data-menu-link
      className="hidden md:flex items-center gap-3 w-full min-h-10 px-3 rounded-xl text-[13px] font-medium text-foreground-muted hover:bg-surface-muted transition-colors"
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

export function Sidebar({ role, email, empresa }: QuemNavega) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);
  const secoes = menuDaPessoa({ role, email, empresa });

  return (
    <>
      {/* O botão do menu desce junto com o notch, senão fica em cima do relógio quando o app está instalado. */}
      <button
        className="fixed top-[calc(0.625rem_+_env(safe-area-inset-top,0px))] left-3 z-50 md:hidden bg-sidebar text-sidebar-foreground w-11 h-11 flex items-center justify-center rounded-xl border border-border"
        onClick={() => setAberto(!aberto)}
        aria-label="Menu"
        aria-expanded={aberto}
        type="button"
      >
        {aberto ? <X size={20} /> : <Menu size={20} />}
      </button>

      {aberto && <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={fechar} />}

      <aside
        className={`menu-lateral fixed top-0 left-0 h-dvh w-60 shrink-0 bg-sidebar text-sidebar-foreground z-40 flex flex-col border-r border-border
          pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]
          transform transition-transform duration-300 md:transition-[width] md:duration-200
          ${aberto ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 md:sticky md:top-0 md:h-dvh md:flex`}
      >
        <div className="px-4 pt-6 pb-4 flex flex-col items-center gap-1 min-h-[104px] justify-center overflow-hidden">
          <span data-menu-rotulo className="flex flex-col items-center">
            <LogoLegacy className="h-16 w-auto" />
            {empresa !== "AGENCIA" && <span className="mt-1 text-[11px] font-medium text-foreground-muted">{EMPRESA_CURTA[empresa]}</span>}
          </span>
          {/* Recolhido, a logo inteira não cabe: fica o "L" amarelo. */}
          <span data-menu-abrir className="hidden md:flex w-10 h-10 rounded-xl bg-accent text-accent-foreground items-center justify-center font-bold text-lg" aria-hidden>
            L
          </span>
        </div>

        <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 pb-3 flex flex-col gap-1">
          {secoes.map((s) => {
            const aberta = secaoAberta(s, pathname);
            const acesaPorDentro = !!s.dentro?.some((i) => estaAceso(i, pathname));
            return (
              <div key={s.href} className="flex flex-col gap-0.5">
                <LinkDoMenu item={s} aceso={aberta} aoClicar={fechar} />
                {aberta && !!s.dentro?.length && (
                  <div data-menu-pasta className="flex flex-col gap-0.5 mb-1.5">
                    {s.dentro.map((i) => (
                      <LinkDoMenu key={i.href} item={i} aceso={acesaPorDentro && estaAceso(i, pathname)} menor aoClicar={fechar} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <PuxarMenu />
        </div>
      </aside>
    </>
  );
}
