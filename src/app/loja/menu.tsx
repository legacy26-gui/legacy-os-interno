"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, KanbanSquare, LayoutDashboard, Megaphone, MessageCircle } from "lucide-react";

const ITENS = [
  { href: "/loja", rotulo: "Painel", icone: LayoutDashboard },
  { href: "/loja/conversas", rotulo: "Conversas", icone: MessageCircle },
  { href: "/loja/crm", rotulo: "CRM", icone: KanbanSquare },
  { href: "/loja/integrador", rotulo: "Integrador", icone: Megaphone },
  { href: "/loja/simulacao", rotulo: "Simulação", icone: Calculator },
];

export function MenuDaLoja({ loja, nome, papel }: { loja: string; nome: string; papel: string }) {
  const p = usePathname();
  const ativo = (h: string) => (h === "/loja" ? p === h : p.startsWith(h));
  return (
    <>
      {/* Computador: barra lateral preta */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 bg-black text-white flex-col z-30 border-r border-white/10">
        <div className="px-5 pt-6 pb-5 border-b border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/loja/legacy-one.webp" alt="Legacy One" className="h-4 w-auto" />
          <p className="mt-4 text-sm font-bold truncate">{loja}</p>
          <p className="text-xs text-white/40">{nome.split(" ")[0]} · {papel}</p>
        </div>
        <nav className="flex-1 p-3 flex flex-col gap-1">
          {ITENS.map((i) => (
            <Link key={i.href} href={i.href} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${ativo(i.href) ? "bg-yellow-400 text-black" : "text-white/70 hover:bg-white/5 hover:text-white"}`}>
              <i.icone size={18} /> {i.rotulo}
            </Link>
          ))}
        </nav>
      </aside>
      {/* Celular: barra de baixo */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-black border-t-2 border-yellow-400 flex pb-[env(safe-area-inset-bottom)]">
        {ITENS.map((i) => (
          <Link key={i.href} href={i.href} className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${ativo(i.href) ? "text-yellow-400" : "text-white/60"}`}>
            <i.icone size={20} /> {i.rotulo}
          </Link>
        ))}
      </nav>
    </>
  );
}
