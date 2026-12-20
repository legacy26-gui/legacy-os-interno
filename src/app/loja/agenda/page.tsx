import Link from "next/link";
import { NotaDoLead } from "@/app/loja/ui";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { configDaLoja } from "@/lib/loja/config";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { BotoesDaVisita } from "./botoes";

export const metadata = { title: "Agenda — Legacy One" };
const SP = 3 * 3600_000;
const agoraMs = () => Date.now();
const diaSP = (d: Date) => new Date(d.getTime() - SP).toISOString().slice(0, 10);
const STATUS: Record<string, { r: string; c: string }> = {
  agendada: { r: "Aguardando confirmação", c: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  confirmada: { r: "Confirmada", c: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  veio: { r: "Veio", c: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  nao_veio: { r: "Não veio", c: "bg-red-500/15 text-red-600" },
  cancelada: { r: "Cancelada", c: "bg-zinc-200 dark:bg-zinc-800 text-zinc-500" },
};
const ORIGEM: Record<string, string> = { app: "marcada no app", ia: "a IA percebeu na conversa", aquila: "agendada pela Áquila" };

export default async function Agenda({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const l = await exigirLojista();
  const { v } = await searchParams;
  const passadas = v === "passadas";
  const agora = agoraMs();
  const inicioHoje = new Date(`${diaSP(new Date(agora))}T00:00:00-03:00`);
  const visitas = await prisma.lojaVisita.findMany({
    where: {
      clientId: l.clientId,
      ...(passadas ? { quando: { lt: inicioHoje, gte: new Date(agora - 30 * 86_400_000) } } : { quando: { gte: inicioHoje } }),
      ...(l.ehDono ? {} : { OR: [{ vendedorId: l.id }, { lead: { vendedorId: l.id } }] }),
    },
    orderBy: { quando: passadas ? "desc" : "asc" },
    include: { lead: { select: { id: true, nome: true, telefone: true, nota: true, vendedor: { select: { nome: true } } } } },
    take: 300,
  });
  const cfg = await configDaLoja(l.clientId);
  const grupos = new Map<string, typeof visitas>();
  for (const x of visitas) { const k = diaSP(x.quando); grupos.set(k, [...(grupos.get(k) ?? []), x]); }
  const hoje = diaSP(new Date(agora)), amanha = diaSP(new Date(agora + 86_400_000));
  const titulo = (k: string) => (k === hoje ? "Hoje" : k === amanha ? "Amanhã" : new Date(`${k}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }));
  const deHoje = grupos.get(hoje) ?? [];
  return (
    <CascaDaLoja>
      <TopoDaTela titulo="Agenda" sub={passadas ? "Visitas dos últimos 30 dias" : `${deHoje.length} visita${deHoje.length === 1 ? "" : "s"} hoje · ${visitas.length} no total`} />
      <div className="max-w-[900px] mx-auto px-4 sm:px-8 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap gap-2 items-center">
          {[{ k: "", r: "Próximas" }, { k: "passadas", r: "Passadas" }].map((a) => <Link key={a.r} href={`/loja/agenda${a.k ? `?v=${a.k}` : ""}`} className={`text-sm font-semibold px-4 py-2 rounded-full ${(v ?? "") === a.k ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D]" : "bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"}`}>{a.r}</Link>)}
          <span className="text-xs text-zinc-500 ml-auto">{cfg.confirmarVisitas ? "Confirmação automática ligada" : l.ehDono ? <Link href="/loja/ajustes" className="underline">Ligar confirmação automática</Link> : null}</span>
        </div>
        {visitas.length === 0 && <p className="text-sm text-zinc-500 text-center py-10">Nenhuma visita {passadas ? "nos últimos 30 dias" : "marcada"}. Marque pelo chat (ícone de calendário) — e quando o cliente combina um dia na conversa, ela aparece aqui sozinha.</p>}
        {[...grupos].map(([k, lista]) => (
          <section key={k} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 first-letter:uppercase">{titulo(k)}</h2>
            {lista.map((x) => {
              const s = STATUS[x.status] ?? STATUS.agendada;
              const passou = x.quando.getTime() < agora && ["agendada", "confirmada"].includes(x.status);
              return (
                <div key={x.id} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-16 shrink-0 text-center rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] py-2"><p className="text-lg font-semibold leading-none">{x.quando.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</p></div>
                    <div className="min-w-0">
                      <Link href={`/loja/conversas/${x.lead.id}`} className="font-semibold hover:underline">{x.lead.nome}</Link>
                      <span className="ml-2 align-middle"><NotaDoLead nota={x.lead.nota} /></span>
                      <p className="text-xs text-zinc-500 truncate">{x.carro ? `${x.carro}` : "sem carro definido"}{x.lead.vendedor ? ` · ${x.lead.vendedor.nome.split(" ")[0]}` : ""} · {ORIGEM[x.origem] ?? x.origem}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${s.c}`}>{s.r}</span>
                        {x.confirmacaoPedidaEm && x.status === "agendada" && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800">pedido de confirmação enviado</span>}
                        {passou && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-500/15 text-red-600">já passou — marque se veio</span>}
                      </div>
                    </div>
                  </div>
                  <BotoesDaVisita id={x.id} status={x.status} />
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </CascaDaLoja>
  );
}
