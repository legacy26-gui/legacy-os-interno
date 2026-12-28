import Link from "next/link";
import { CalendarDays, Car, CheckCircle2, MessageCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { filaDoVendedor, haQuanto, type ClienteNaFila } from "@/lib/loja/para-responder";
import { CascaDaLoja, TopoDaTela } from "./casca";
import { ConversaComFalcao } from "./conversa";
import { AssumirAqui } from "./conversas/assumir";
import { NotaDoLead, ds } from "./ui";

// A primeira tela do VENDEDOR: quem responder agora e quem vem hoje. Números da loja, FIPE e estratégia são do dono.

const SP = 3 * 3600_000;
const MOTIVO = { esperando: "Esperando resposta", retorno: "Retorno combinado", novo: "Chegou e ninguém chamou" } as const;
const SUGESTOES = ["Qual carro mostrar pra quem quer SUV?", "Como respondo quem achou caro?", "Quais carros têm bom argumento de preço?"];

export async function HojeDoVendedor({ l }: { l: { id: string; nome: string; clientId: string } }) {
  const agora = new Date();
  const inicio = new Date(`${new Date(agora.getTime() - SP).toISOString().slice(0, 10)}T00:00:00-03:00`);
  const [leads, visitas] = await Promise.all([
    prisma.lojaLead.findMany({
      // Os dele e os sem vendedor: a mesma regra da lista de conversas.
      where: { clientId: l.clientId, etapa: { notIn: ["vendido", "perdido"] }, OR: [{ vendedorId: l.id }, { vendedorId: null }] },
      orderBy: [{ ultimaMensagemEm: { sort: "desc", nulls: "last" } }, { criadoEm: "desc" }],
      take: 300,
      select: {
        id: true, nome: true, carroInteresse: true, nota: true, notaMotivo: true, etapa: true, vendedorId: true, iaAtiva: true, proximoContato: true, criadoEm: true,
        mensagens: { where: { de: { not: "nota" } }, orderBy: { criadoEm: "desc" }, take: 1, select: { de: true, criadoEm: true } },
      },
    }),
    prisma.lojaVisita.findMany({
      where: {
        clientId: l.clientId, status: { in: ["agendada", "confirmada"] }, quando: { gte: inicio, lt: new Date(inicio.getTime() + 86_400_000) },
        OR: [{ vendedorId: l.id }, { lead: { vendedorId: l.id } }],
      },
      orderBy: { quando: "asc" },
      select: { id: true, quando: true, status: true, lead: { select: { id: true, nome: true, carroInteresse: true } } },
    }),
  ]);
  const fila = filaDoVendedor(leads.map((x) => ({ ...x, ultima: x.mensagens[0] ?? null })), l.id, agora);

  return (
    <CascaDaLoja>
      <TopoDaTela titulo={`Olá, ${l.nome.split(" ")[0]}`} sub={fila.length === 0 ? "Ninguém esperando você" : `${fila.length} ${fila.length === 1 ? "cliente" : "clientes"} para responder agora`} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
        <main className="flex flex-col gap-6 min-w-0">
          <section className={`${ds.card} overflow-hidden`}>
            <h2 className="px-5 py-4 font-semibold flex items-center gap-2.5"><MessageCircle size={18} strokeWidth={1.6} className="text-yellow-600 dark:text-yellow-400" aria-hidden /> Responder agora</h2>
            {fila.length === 0 ? (
              <p className="px-5 pb-6 text-sm text-zinc-500 flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-600" aria-hidden /> Tudo respondido.</p>
            ) : (
              <ul className="border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                {fila.slice(0, 20).map((c) => <Cliente key={c.id} c={c} agora={agora} />)}
              </ul>
            )}
            {fila.length > 20 && <Link href="/loja/conversas" className="block px-5 py-4 text-sm font-semibold border-t border-zinc-200 dark:border-zinc-800">Ver os outros {fila.length - 20}</Link>}
          </section>

          <section className={`${ds.card} overflow-hidden`}>
            <h2 className="px-5 py-4 font-semibold flex items-center gap-2.5"><CalendarDays size={18} strokeWidth={1.6} className="text-yellow-600 dark:text-yellow-400" aria-hidden /> Visitas de hoje</h2>
            {visitas.length === 0 ? <p className="px-5 pb-6 text-sm text-zinc-500">Nenhuma visita sua marcada para hoje.</p> : (
              <ul className="border-t border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-200 dark:divide-zinc-800">
                {visitas.map((v) => (
                  <li key={v.id}>
                    <Link href={`/loja/conversas/${v.lead.id}`} className="px-5 py-4 flex items-center gap-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                      <b className="text-lg tabular-nums">{v.quando.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</b>
                      <span className="min-w-0 flex-1"><b className="block truncate">{v.lead.nome}</b><span className="block text-sm text-zinc-500 truncate">{v.lead.carroInteresse ?? "Carro não informado"}</span></span>
                      <span className={`text-xs font-semibold ${v.status === "confirmada" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}>{v.status === "confirmada" ? "Confirmada" : "Falta confirmar"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-4">
          <Link href="/loja/estoque" className={`${ds.card} px-5 py-4 flex items-center gap-3 font-semibold hover:border-yellow-400`}><Car size={18} strokeWidth={1.6} aria-hidden /> Ver estoque</Link>
          <ConversaComFalcao nome={l.nome} sugestoes={SUGESTOES} exemplo="Ex.: tem SUV até 90 mil?" />
        </aside>
      </div>
    </CascaDaLoja>
  );
}

function Cliente({ c, agora }: { c: ClienteNaFila; agora: Date }) {
  return (
    <li className="flex items-center gap-3 pr-4 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
      <Link href={`/loja/conversas/${c.id}`} className="min-w-0 flex-1 px-5 py-4">
        <span className="flex items-center gap-2.5"><b className="truncate">{c.nome}</b><NotaDoLead nota={c.nota} titulo={c.notaMotivo} /></span>
        {c.carro && <span className="block text-sm text-zinc-500 truncate">{c.carro}</span>}
        <span className={`block text-[13px] mt-0.5 font-medium ${c.motivo === "esperando" ? "text-red-700 dark:text-red-400" : "text-zinc-600 dark:text-zinc-400"}`}>{MOTIVO[c.motivo]} · {haQuanto(c.desde, agora)}</span>
      </Link>
      {c.paraAssumir && <AssumirAqui id={c.id} />}
    </li>
  );
}
