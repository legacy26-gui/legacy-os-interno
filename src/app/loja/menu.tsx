"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarDays, Calculator, Car, KanbanSquare, Wallet, LayoutDashboard, Megaphone, MessageCircle, PanelLeftClose, PanelLeftOpen, Settings } from "lucide-react";
import { avisosDaLoja } from "@/lib/actions/loja";

const ITENS = [
  { href: "/loja", rotulo: "Painel", icone: LayoutDashboard },
  { href: "/loja/conversas", rotulo: "Conversas", icone: MessageCircle },
  { href: "/loja/crm", rotulo: "CRM", icone: KanbanSquare },
  { href: "/loja/agenda", rotulo: "Agenda", icone: CalendarDays },
  { href: "/loja/estoque", rotulo: "Estoque", icone: Car },
  { href: "/loja/integrador", rotulo: "Integrador", icone: Megaphone },
  { href: "/loja/simulacao", rotulo: "Simulação", icone: Calculator },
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
            const nt = new Notification(`💬 ${a.ultimo.nome}`, { body: a.ultimo.texto.replace(/^\*[^*]+:\*\n/, "").slice(0, 120), tag: a.ultimo.id });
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

export function MenuDaLoja({ loja, nome, papel, semBarraNoCelular }: { loja: string; nome: string; papel: string; semBarraNoCelular?: boolean }) {
  const p = usePathname();
  const ativo = (h: string) => (h === "/loja" ? p === h : p.startsWith(h));
  const naoLidas = useAvisos();
  const [fechado, setFechado] = useState(false);
  const [podeAvisar, setPodeAvisar] = useState(true);
  useEffect(() => {
    // Lê a preferência só no navegador (no servidor não existe localStorage) — por isso no efeito.
    /* eslint-disable react-hooks/set-state-in-effect */
    try { setFechado(localStorage.getItem("loja-menu") === "fechado"); } catch {}
    setPodeAvisar(typeof Notification === "undefined" || Notification.permission !== "default");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);
  useEffect(() => {
    document.documentElement.dataset.menu = fechado ? "fechado" : "aberto";
    try { localStorage.setItem("loja-menu", fechado ? "fechado" : "aberto"); } catch {}
  }, [fechado]);
  const itens = papel === "Dono" ? [...ITENS, { href: "/loja/financeiro", rotulo: "Financeiro", icone: Wallet }, { href: "/loja/ajustes", rotulo: "Ajustes", icone: Settings }] : ITENS;
  const selo = (h: string) => (h === "/loja/conversas" && naoLidas > 0 ? <span className="ml-auto text-[10px] font-black bg-emerald-500 text-white rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">{naoLidas > 99 ? "99+" : naoLidas}</span> : null);
  return (
    <>
      <style>{`@media (min-width:1024px){html[data-menu=fechado] .casca-loja{padding-left:4.5rem}} @media print{.casca-loja{padding-left:0!important;padding-bottom:0!important;background:#fff!important} aside,nav{display:none!important}}`}</style>
      {/* Computador: barra lateral preta (recolhe pra só ícones) */}
      <aside className={`hidden lg:flex fixed inset-y-0 left-0 ${fechado ? "w-[4.5rem]" : "w-60"} bg-black text-white flex-col z-30 border-r border-white/10 transition-[width]`}>
        <div className={`pt-6 pb-5 border-b border-white/10 ${fechado ? "px-3" : "px-5"}`}>
          {fechado ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/loja/l1.webp" alt="Legacy One" className="w-9 h-9 mx-auto" />
          ) : (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-4 w-auto" />
              <p className="mt-4 text-sm font-bold truncate">{loja}</p>
              <p className="text-xs text-white/40">{nome.split(" ")[0]} · {papel}</p>
            </>
          )}
        </div>
        <nav className="flex-1 p-3 flex flex-col gap-1">
          {itens.map((i) => (
            <Link key={i.href} href={i.href} title={i.rotulo} className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${fechado ? "justify-center" : ""} ${ativo(i.href) ? "bg-yellow-400 text-black" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>
              <i.icone size={18} className="shrink-0" /> {!fechado && i.rotulo}
              {fechado ? (i.href === "/loja/conversas" && naoLidas > 0 && <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-500" />) : selo(i.href)}
            </Link>
          ))}
        </nav>
        {!podeAvisar && !fechado && (
          <button onClick={() => Notification.requestPermission().then(() => setPodeAvisar(true))} className="mx-3 mb-2 text-xs font-semibold text-left rounded-xl bg-yellow-400/15 text-yellow-300 px-3 py-2">🔔 Ativar avisos de mensagem nova</button>
        )}
        <button onClick={() => setFechado(!fechado)} className={`m-3 flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-white/50 hover:text-white hover:bg-white/5 ${fechado ? "justify-center" : ""}`} title={fechado ? "Abrir menu" : "Fechar menu"}>
          {fechado ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /> Fechar menu</>}
        </button>
      </aside>
      {/* Celular: barra de baixo */}
      <nav className={`${semBarraNoCelular ? "hidden" : ""} lg:hidden fixed bottom-0 inset-x-0 z-40 bg-black border-t-2 border-yellow-400 flex overflow-x-auto pb-[env(safe-area-inset-bottom)]`}>
        {itens.map((i) => (
          <Link key={i.href} href={i.href} className={`relative flex-1 min-w-[4.25rem] shrink-0 flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold ${ativo(i.href) ? "text-yellow-400" : "text-white/60"}`}>
            <i.icone size={20} /> {i.rotulo}
            {i.href === "/loja/conversas" && naoLidas > 0 && <span className="absolute top-1 left-1/2 ml-2 text-[9px] font-black bg-emerald-500 text-white rounded-full min-w-4 h-4 px-1 flex items-center justify-center">{naoLidas > 99 ? "99+" : naoLidas}</span>}
          </Link>
        ))}
      </nav>
    </>
  );
}
