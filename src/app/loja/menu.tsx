"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bell, Loader2, CalendarDays, Calculator, Car, FileText, KanbanSquare, LayoutDashboard, LogOut, Megaphone, MessageCircle, Moon, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Settings, Sun, Wallet, X } from "lucide-react";
import { IconeDaAquila } from "./aquila-marca";
import { AvisoDaAquila } from "./aviso-da-aquila";
import { useCopiloto } from "./copiloto";
import { LogoLegacyOne } from "./logo";
import { avisosDaLoja, sairDoAppDaLoja } from "@/lib/actions/loja";

type Item = { href: string; rotulo: string; icone: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>; dono?: boolean };
// As 5 do celular (barra de baixo) são as primeiras 4 + "Mais".
const PRINCIPAIS: Item[] = [
  { href: "/loja", rotulo: "Painel", icone: LayoutDashboard },
  { href: "/loja/conversas", rotulo: "Conversas", icone: MessageCircle },
  { href: "/loja/aquila", rotulo: "Áquila", icone: IconeDaAquila },
  { href: "/loja/crm", rotulo: "CRM", icone: KanbanSquare },
];
const OUTROS: Item[] = [
  { href: "/loja/agenda", rotulo: "Agenda", icone: CalendarDays },
  { href: "/loja/estoque", rotulo: "Estoque", icone: Car },
  { href: "/loja/integrador", rotulo: "Integrador", icone: Megaphone },
  { href: "/loja/simulacao", rotulo: "Simulação", icone: Calculator },
  { href: "/loja/financeiro", rotulo: "Financeiro", icone: Wallet, dono: true },
  { href: "/loja/relatorio", rotulo: "Relatório", icone: FileText, dono: true },
  { href: "/loja/ajustes", rotulo: "Ajustes", icone: Settings, dono: true },
];

// Avisa quando chega mensagem nova: número no menu, som e notificação do navegador (se o vendedor deixou).
function useAvisos() {
  const [n, setN] = useState(0);
  const antes = useRef<number | null>(null);
  useEffect(() => {
    let vivo = true;
    const olhar = async () => {
      try {
        const a = await avisosDaLoja();
        if (!vivo) return;
        setN(a.naoLidas);
        if (antes.current !== null && a.naoLidas > antes.current && a.ultimo) {
          try { new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=").play().catch(() => {}); } catch {}
          if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
            const nt = new Notification(a.ultimo.nome, { body: a.ultimo.texto.replace(/^\*[^*]+:\*\n/, "").slice(0, 120), tag: a.ultimo.id });
            nt.onclick = () => { window.focus(); window.location.href = `/loja/conversas/${a.ultimo!.id}`; };
          }
        }
        antes.current = a.naoLidas;
      } catch {}
    };
    olhar();
    const t = setInterval(olhar, 15000);
    return () => { vivo = false; clearInterval(t); };
  }, []);
  return n;
}

function trocarTema(): boolean {
  const escuro = !document.documentElement.classList.contains("dark");
  document.documentElement.classList.toggle("dark", escuro);
  try { localStorage.setItem("loja-tema", escuro ? "escuro" : "claro"); } catch {}
  return escuro;
}

export function MenuDaLoja({ eu, loja, nome, papel, semBarraNoCelular }: { eu: string; loja: string; nome: string; papel: string; semBarraNoCelular?: boolean }) {
  const p = usePathname();
  const ativo = (h: string) => (h === "/loja" ? p === h : p.startsWith(h));
  const naoLidas = useAvisos();
  const copiloto = useCopiloto();
  const [fechado, setFechado] = useState(false);
  const [mais, setMais] = useState(false);
  const [escuro, setEscuro] = useState(true);
  const [podeAvisar, setPodeAvisar] = useState(true);
  useEffect(() => {
    // Preferências que só existem no navegador (no servidor não há localStorage) — por isso no efeito.
    /* eslint-disable react-hooks/set-state-in-effect */
    try { setFechado(localStorage.getItem("loja-menu") === "fechado"); } catch {}
    setEscuro(document.documentElement.classList.contains("dark"));
    setPodeAvisar(typeof Notification === "undefined" || Notification.permission !== "default");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    document.documentElement.dataset.menu = fechado ? "fechado" : "aberto";
    try { localStorage.setItem("loja-menu", fechado ? "fechado" : "aberto"); } catch {}
  }, [fechado]);
  const ehDono = papel === "Dono";
  // Pro vendedor a primeira tela é a fila de clientes, não um painel de números.
  const principais = ehDono ? PRINCIPAIS : PRINCIPAIS.map((i) => (i.href === "/loja" ? { ...i, rotulo: "Hoje" } : i));
  const outros = OUTROS.filter((i) => !i.dono || ehDono);
  const selo = (h: string) => h === "/loja/aquila" ? (copiloto.pensandoDesde ? <Loader2 size={14} className="ml-auto animate-spin" aria-label="Pensando" /> : copiloto.naoVista ? <span className="ml-auto w-2.5 h-2.5 rounded-full bg-yellow-400" aria-label="Resposta nova" /> : null) : (h === "/loja/conversas" && naoLidas > 0 ? <span className="ml-auto text-[10px] font-semibold bg-yellow-400 text-[#090B0D] rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center tabular-nums">{naoLidas > 99 ? "99+" : naoLidas}</span> : null);
  const linha = (i: Item, compacto = false) => (
    <Link key={i.href} href={i.href} title={i.rotulo} onClick={() => setMais(false)}
      className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] ${compacto ? "justify-center" : ""} ${ativo(i.href) ? "bg-zinc-900/[0.06] dark:bg-white/[0.06] text-zinc-900 dark:text-white" : "text-zinc-600 dark:text-[#9298A1] hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.04] hover:text-zinc-900 dark:hover:text-white"}`}>
      {ativo(i.href) && <span className="absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-yellow-400" />}
      <i.icone size={18} strokeWidth={1.6} className={`shrink-0 ${ativo(i.href) ? "text-yellow-700 dark:text-yellow-400" : ""}`} /> {!compacto && i.rotulo}
      {compacto ? (i.href === "/loja/conversas" && naoLidas > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-yellow-400" />) : selo(i.href)}
    </Link>
  );
  return (
    <>
      <AvisoDaAquila eu={eu} />
      <style>{`@media (min-width:1024px){html[data-menu=fechado] .casca-loja{padding-left:4.5rem}} @media print{.casca-loja{padding-left:0!important;padding-bottom:0!important;background:#fff!important} aside,nav{display:none!important}}`}</style>

      {/* Computador: barra lateral (recolhe pra só ícones) */}
      <aside className={`hidden lg:flex fixed inset-y-0 left-0 ${fechado ? "w-[4.5rem]" : "w-60"} bg-[#FFFFFF] dark:bg-[#0C0E11] text-zinc-900 dark:text-white flex-col z-30 border-r border-zinc-200 dark:border-[#282C32] transition-[width] duration-300`}>
        <div className={`pt-7 pb-6 ${fechado ? "px-3" : "px-5"}`}>
          {fechado ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/loja/l1.webp" alt="Legacy One" className="w-8 h-8 mx-auto" />
          ) : (
            <>
              <LogoLegacyOne className="h-3.5 w-auto" />
              <p className="mt-6 text-[13px] font-medium truncate">{loja}</p>
              <p className="text-[11px] text-zinc-600 dark:text-[#9298A1]">{nome.split(" ")[0]} · {papel}</p>
            </>
          )}
        </div>
        <nav className="flex-1 px-3 flex flex-col gap-0.5 overflow-y-auto">
          {principais.map((i) => linha(i, fechado))}
          <div className="my-2 mx-3 border-t border-zinc-200 dark:border-[#282C32]" />
          {outros.map((i) => linha(i, fechado))}
        </nav>
        <div className="p-3 flex flex-col gap-0.5 border-t border-zinc-200 dark:border-[#282C32]">
          {!podeAvisar && !fechado && (
            <button onClick={() => Notification.requestPermission().then(() => setPodeAvisar(true))} className="flex items-center gap-3 px-3 py-2 rounded-xl text-[12px] text-yellow-700 dark:text-yellow-400 hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.04]"><Bell size={16} strokeWidth={1.6} /> Ativar avisos</button>
          )}
          <button onClick={() => setEscuro(trocarTema())} className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[12px] text-zinc-600 dark:text-[#9298A1] hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.04] ${fechado ? "justify-center" : ""}`} title="Trocar tema">
            {escuro ? <Sun size={16} strokeWidth={1.6} /> : <Moon size={16} strokeWidth={1.6} />} {!fechado && (escuro ? "Modo claro" : "Modo escuro")}
          </button>
          <button onClick={() => setFechado(!fechado)} className={`flex items-center gap-3 px-3 py-2 rounded-xl text-[12px] text-zinc-600 dark:text-[#9298A1] hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-900/[0.05] dark:hover:bg-white/[0.04] ${fechado ? "justify-center" : ""}`} title={fechado ? "Abrir menu" : "Fechar menu"}>
            {fechado ? <PanelLeftOpen size={16} strokeWidth={1.6} /> : <><PanelLeftClose size={16} strokeWidth={1.6} /> Recolher menu</>}
          </button>
        </div>
      </aside>

      {/* Celular: 5 opções embaixo (4 principais + Mais) */}
      <nav className={`${semBarraNoCelular ? "hidden" : ""} lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FFFFFF]/95 dark:bg-[#0C0E11]/95 backdrop-blur border-t border-zinc-200 dark:border-[#282C32] grid grid-cols-5 pb-[env(safe-area-inset-bottom)]`}>
        {principais.map((i) => i.href === "/loja/aquila" ? (
          <Link key={i.href} href={i.href} className="relative flex flex-col items-center justify-end pb-2 text-[10px] font-semibold text-yellow-700 dark:text-yellow-400">
            <span className="absolute -top-5 w-14 h-14 rounded-full bg-yellow-400 text-[#090B0D] border-4 border-[#0C0E11] flex items-center justify-center"><IconeDaAquila size={30} /></span> {i.rotulo}
          </Link>
        ) : (
          <Link key={i.href} href={i.href} className={`relative flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10px] ${ativo(i.href) ? "text-yellow-700 dark:text-yellow-400" : "text-zinc-600 dark:text-[#9298A1]"}`}>
            <i.icone size={21} strokeWidth={1.6} /> {i.rotulo}
            {i.href === "/loja/conversas" && naoLidas > 0 && <span className="absolute top-1.5 left-1/2 ml-2 text-[9px] font-semibold bg-yellow-400 text-[#090B0D] rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{naoLidas > 99 ? "99+" : naoLidas}</span>}
          </Link>
        ))}
        <button onClick={() => setMais(true)} className={`flex flex-col items-center gap-1 pt-2.5 pb-2 text-[10px] ${outros.some((i) => ativo(i.href)) ? "text-yellow-700 dark:text-yellow-400" : "text-zinc-600 dark:text-[#9298A1]"}`}><MoreHorizontal size={21} strokeWidth={1.6} /> Mais</button>
      </nav>

      {/* "Mais" no celular: folha de baixo com o resto */}
      {mais && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/60 flex items-end" onClick={() => setMais(false)}>
          <div className="w-full bg-[#FFFFFF] dark:bg-[#111419] text-zinc-900 dark:text-white border-t border-zinc-200 dark:border-[#282C32] rounded-t-3xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3 px-1">
              <div><p className="lo-rotulo text-zinc-600 dark:text-[#9298A1]">{loja}</p><p className="text-[13px] mt-0.5">{nome.split(" ")[0]} · {papel}</p></div>
              <button onClick={() => setMais(false)} aria-label="Fechar" className="p-2 text-zinc-600 dark:text-[#9298A1]"><X size={20} /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {outros.map((i) => (
                <Link key={i.href} href={i.href} onClick={() => setMais(false)} className={`flex flex-col items-center gap-2 py-4 rounded-2xl border ${ativo(i.href) ? "border-yellow-500 dark:border-yellow-400/60 text-yellow-700 dark:text-yellow-400" : "border-zinc-200 dark:border-[#282C32] text-zinc-900 dark:text-[#F5F5F5]"}`}>
                  <i.icone size={22} strokeWidth={1.6} /><span className="text-[12px]">{i.rotulo}</span>
                </Link>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button onClick={() => setEscuro(trocarTema())} className="flex items-center justify-center gap-2 py-3 rounded-2xl border border-zinc-200 dark:border-[#282C32] text-[13px] text-zinc-600 dark:text-[#9298A1]">{escuro ? <Sun size={16} /> : <Moon size={16} />} {escuro ? "Modo claro" : "Modo escuro"}</button>
              <button onClick={() => sairDoAppDaLoja()} className="flex items-center justify-center gap-2 py-3 rounded-2xl border border-zinc-200 dark:border-[#282C32] text-[13px] text-zinc-600 dark:text-[#9298A1]"><LogOut size={16} /> Sair</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
