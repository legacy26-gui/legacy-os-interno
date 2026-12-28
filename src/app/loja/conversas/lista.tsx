import Link from "next/link";
import { NotaDoLead } from "@/app/loja/ui";
import { prisma } from "@/lib/prisma";
import { configDaLoja } from "@/lib/loja/config";
import { IconeDaAquila } from "../aquila-marca";
import { AoVivo } from "./ao-vivo";
import { AssumirAqui } from "./assumir";

// A lista de conversas (estilo WhatsApp). Usada sozinha no celular e na coluna da esquerda no computador.
const hora = (d: Date) => {
  const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const dia = new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  return dia === hoje ? d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
};
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
const COR = ["bg-sky-600", "bg-violet-600", "bg-emerald-600", "bg-rose-600", "bg-amber-600", "bg-teal-600"];

export async function ListaDeConversas({ l, ativo, filtro, busca }: { l: { id: string; clientId: string; ehDono: boolean }; ativo?: string; filtro?: string; busca?: string }) {
  const leads = await prisma.lojaLead.findMany({
    where: {
      clientId: l.clientId,
      AND: [
        ...(l.ehDono ? [] : [{ OR: [{ vendedorId: l.id }, { vendedorId: null }] }]),
        ...(filtro === "naolidas" ? [{ naoLidas: { gt: 0 } }] : filtro === "minhas" ? [{ vendedorId: l.id }] : filtro === "aquila" ? [{ iaAtiva: true }] : filtro === "vendedor" ? [{ iaAtiva: false }] : filtro === "novos" ? [{ OR: [{ vendedorId: null }, { etapa: "novo" }] }] : []),
        ...(busca ? [{ OR: [{ nome: { contains: busca, mode: "insensitive" as const } }, { telefone: { contains: busca.replace(/\D/g, "") || "x" } }, { carroInteresse: { contains: busca, mode: "insensitive" as const } }] }] : []),
        filtro === "encerradas" ? { etapa: { in: ["vendido", "perdido"] } } : { etapa: { notIn: ["vendido", "perdido"] } },
      ],
    },
    orderBy: [{ ultimaMensagemEm: { sort: "desc", nulls: "last" } }, { criadoEm: "desc" }],
    include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 1, select: { texto: true, de: true } }, vendedor: { select: { nome: true } } },
    take: 200,
  });
  const { etapas: ETAPAS } = await configDaLoja(l.clientId);
  const abas = [{ v: "", r: "Todas" }, { v: "naolidas", r: "Não lidas" }, { v: "aquila", r: "Áquila" }, { v: "vendedor", r: l.ehDono ? "Vendedor" : "Comigo" }, { v: "encerradas", r: "Encerradas" }];
  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900">
      <AoVivo />
      <div className="p-3 flex flex-col gap-2 border-b border-zinc-200 dark:border-zinc-800">
        <form><input name="q" defaultValue={busca} placeholder="Buscar nome, telefone ou carro" className="w-full px-4 py-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-base sm:text-sm outline-none focus:ring-2 focus:ring-yellow-400" />{filtro && <input type="hidden" name="f" value={filtro} />}</form>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {abas.map((a) => <Link key={a.r} href={`/loja/conversas${a.v ? `?f=${a.v}` : ""}`} className={`shrink-0 text-xs font-semibold px-3 min-h-9 inline-flex items-center rounded-full ${(filtro ?? "") === a.v ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D]" : "bg-zinc-100 dark:bg-zinc-800"}`}>{a.r}</Link>)}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {leads.length === 0 && <p className="p-6 text-sm text-zinc-500 text-center">Nenhuma conversa aqui.</p>}
        {leads.map((x, i) => {
          const ult = x.mensagens[0];
          const etapa = ETAPAS.find((e) => e.id === x.etapa);
          return (
            <Link key={x.id} href={`/loja/conversas/${x.id}`} className={`flex items-center gap-3 px-3 py-3 border-b border-zinc-100 dark:border-zinc-800/60 ${ativo === x.id ? "bg-yellow-50 dark:bg-yellow-400/10" : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"}`}>
              <span className={`w-12 h-12 rounded-full ${COR[i % COR.length]} text-white font-semibold flex items-center justify-center shrink-0`}>{iniciais(x.nome)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <p className="font-semibold truncate flex-1">{x.nome}<span className="ml-2 align-middle"><NotaDoLead nota={x.nota} titulo={x.notaMotivo} /></span></p>
                  <span className={`text-[11px] shrink-0 ${x.naoLidas ? "text-emerald-600 font-semibold" : "text-zinc-500"}`}>{x.ultimaMensagemEm ? hora(x.ultimaMensagemEm) : ""}</span>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-sm text-zinc-500 truncate flex-1">{ult ? `${ult.de === "loja" ? "" : ult.de === "nota" ? "" : ""}${ult.texto.replace(/^\*[^*]+:\*\n/, "")}` : x.carroInteresse ? `${x.carroInteresse}` : "Sem mensagens"}</p>
                  {x.naoLidas > 0 && <span className="text-[11px] font-semibold bg-emerald-500 text-white rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center shrink-0">{x.naoLidas}</span>}
                </div>
                <p className="text-[10px] text-zinc-400 mt-0.5 flex items-center gap-1.5"><span className={`w-1.5 h-1.5 rounded-full ${etapa?.cor ?? "bg-zinc-400"}`} />{etapa?.nome}{x.iaAtiva ? <span className="inline-flex items-center gap-1 font-semibold text-yellow-700 dark:text-yellow-400"> · <IconeDaAquila size={11} /> Áquila</span> : null}{x.vendedor ? ` · ${x.vendedor.nome.split(" ")[0]}` : " · sem vendedor"}{x.origem !== "whatsapp" ? ` · ${x.origem}` : ""}</p>
              </div>
              {(!x.vendedorId || (x.vendedorId === l.id && x.etapa === "novo")) && <AssumirAqui id={x.id} />}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
