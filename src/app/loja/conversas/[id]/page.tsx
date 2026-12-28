import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { vemDaAquila } from "@/lib/loja/aquila";
import { configDaLoja } from "@/lib/loja/config";
import { CascaDaLoja } from "../../casca";
import { ListaDeConversas } from "../lista";
import { Chat } from "./chat";

export const metadata = { title: "Conversa — Legacy One" };

export default async function Conversa({ params }: { params: Promise<{ id: string }> }) {
  const l = await exigirLojista();
  const { id } = await params;
  const lead = await prisma.lojaLead.findFirst({ where: { id, clientId: l.clientId }, include: { vendedor: { select: { nome: true } }, visitas: { where: { status: { in: ["agendada", "confirmada"] } }, orderBy: { quando: "asc" }, take: 1 } } });
  if (!lead || (!l.ehDono && lead.vendedorId && lead.vendedorId !== l.id)) notFound();
  const carros = await prisma.estoqueCarro.findMany({ where: { clientId: l.clientId, sumiuEm: null }, orderBy: { primeiraVezEm: "desc" }, take: 150, select: { id: true, titulo: true, precoCents: true, foto: true, anoModelo: true, url: true } });
  const [daAquila, iaDoApp] = await Promise.all([vemDaAquila(lead.id), configDaLoja(l.clientId).then((c) => c.iaAtende)]);
  return (
    <CascaDaLoja telaCheia>
      <div className="lg:grid lg:grid-cols-[380px_minmax(0,1fr)] h-dvh">
        <div className="hidden lg:block h-full border-r border-zinc-200 dark:border-zinc-800 min-h-0"><ListaDeConversas l={l} ativo={id} /></div>
        <Chat
          id={lead.id} nome={lead.nome} telefone={lead.telefone} carro={lead.carroInteresse ?? ""} valorCents={lead.valorCents ?? 0}
          vendedor={lead.vendedor?.nome.split(" ")[0] ?? null} eu={l.nome.split(" ")[0]}
          carros={carros.map((c) => ({ id: c.id, titulo: c.titulo, precoCents: c.precoCents, foto: c.foto?.startsWith("https://") ? c.foto : null, ano: c.anoModelo, url: c.url }))}
          aquilaAtendendo={lead.iaAtiva} podeDevolver={!!lead.telefone && (daAquila || iaDoApp)}
          nota={lead.nota} notaMotivo={lead.notaMotivo}
          visita={lead.visitas[0] ? { quando: lead.visitas[0].quando.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }), status: lead.visitas[0].status } : null}
          semDono={!l.ehDono && (!lead.vendedorId || lead.etapa === "novo")}
        />
      </div>
    </CascaDaLoja>
  );
}
