import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { ORIGENS } from "@/lib/loja/crm";
import { CascaDaLoja, TopoDaTela } from "../casca";
import { Funil, NovoLead } from "./funil";
import { configDaLoja } from "@/lib/loja/config";

export const metadata = { title: "CRM — Legacy One" };

const quando = (d: Date) => {
  const min = Math.round((Date.now() - d.getTime()) / 60000);
  return min < 60 ? `há ${Math.max(1, min)} min` : min < 1440 ? `há ${Math.round(min / 60)}h` : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" });
};
const agoraMs = () => Date.now();

export default async function Crm({ searchParams }: { searchParams: Promise<{ origem?: string }> }) {
  const l = await exigirLojista();
  const { origem } = await searchParams;
  const trinta = new Date(agoraMs() - 30 * 86_400_000);
  const leads = await prisma.lojaLead.findMany({
    where: {
      clientId: l.clientId,
      ...(origem && ORIGENS[origem] ? { origem } : {}),
      AND: [
        ...(l.ehDono ? [] : [{ OR: [{ vendedorId: l.id }, { vendedorId: null }] }]),
        { OR: [{ etapa: { notIn: ["vendido", "perdido"] } }, { atualizadoEm: { gte: trinta } }] },
      ],
    },
    orderBy: [{ ultimaMensagemEm: { sort: "desc", nulls: "last" } }, { criadoEm: "desc" }],
    include: { vendedor: { select: { nome: true } } },
    take: 500,
  });
  const w = await prisma.lojaWhatsapp.findUnique({ where: { clientId: l.clientId }, select: { ultimoEventoEm: true } });
  const { etapas } = await configDaLoja(l.clientId);
  const agora = agoraMs();
  const abertos = leads.filter((x) => !["vendido", "perdido"].includes(x.etapa));
  const vendidos = leads.filter((x) => x.etapa === "vendido").length;
  const naoLidas = leads.reduce((s, x) => s + x.naoLidas, 0);
  const origens = [...new Set(leads.map((x) => x.origem))];

  return (
    <CascaDaLoja>
      <TopoDaTela titulo="CRM" sub={w ? `WhatsApp espelhado${w.ultimoEventoEm ? ` · última mensagem ${quando(w.ultimoEventoEm)}` : ""}` : "Funil de vendas da loja"} acao={<NovoLead />} />
      <div className="max-w-[1600px] mx-auto px-4 sm:px-8 py-5 flex flex-col gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
          {[
            { r: "Leads em aberto", v: abertos.length },
            { r: "Mensagens não lidas", v: naoLidas, d: naoLidas > 0 },
            { r: "Vendidos (30 dias)", v: vendidos },
            { r: "Conversão (30 dias)", v: leads.length ? `${Math.round((vendidos / leads.length) * 100)}%` : "—" },
          ].map((c) => (
            <div key={c.r} className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-4">
              <p className={`text-2xl font-semibold ${c.d ? "text-emerald-600" : ""}`}>{c.v}</p>
              <p className="text-xs text-zinc-500 font-semibold">{c.r}</p>
            </div>
          ))}
        </div>
        {l.ehDono && <Link href="/loja/ajustes" className="self-end -mb-2 text-xs font-semibold text-zinc-500 hover:text-foreground">Personalizar funil</Link>}
        {!w && <p className="rounded-xl bg-white dark:bg-[#111419] border border-zinc-200 dark:border-zinc-800 border-l-2 border-l-yellow-400 px-4 py-3 text-[13px] text-zinc-600 dark:text-zinc-300">O WhatsApp da loja ainda não está espelhado aqui. Peça pra equipe Legacy ligar — aí toda conversa vira lead sozinha.</p>}
        {origens.length > 1 && (
          <div className="flex gap-2 flex-wrap text-xs font-semibold">
            <Link href="/loja/crm" className={`px-3 py-1.5 rounded-full border ${!origem ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] border-black" : "border-zinc-300 dark:border-zinc-700"}`}>Todos</Link>
            {origens.map((o) => <Link key={o} href={`/loja/crm?origem=${o}`} className={`px-3 py-1.5 rounded-full border ${origem === o ? "bg-zinc-900 text-white dark:bg-white dark:text-[#090B0D] border-black" : "border-zinc-300 dark:border-zinc-700"}`}>{ORIGENS[o] ?? o}</Link>)}
          </div>
        )}
        <Funil etapas={etapas} leads={leads.map((x) => ({
          id: x.id, nome: x.nome, telefone: x.telefone, origem: x.origem, carro: x.carroInteresse, etapa: x.etapa, valorCents: x.valorCents, vendedor: x.vendedor?.nome.split(" ")[0] ?? null,
          ultima: x.ultimaMensagemEm ? quando(x.ultimaMensagemEm) : null, naoLidas: x.naoLidas,
          prox: x.proximoContato ? x.proximoContato.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : null,
          atrasado: !!x.proximoContato && x.proximoContato.getTime() < agora,
          nota: (x.analiseIa as { nota?: number } | null)?.nota ?? null,
          temperatura: x.nota,
        }))} />
      </div>
    </CascaDaLoja>
  );
}
