import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { ORIGENS } from "@/lib/loja/crm";
import { CascaDaLoja, TopoDaTela } from "../../casca";
import { TelaDoLead } from "./conversa";
import { FichaDoCliente } from "./ficha-cliente";
import { configDaLoja } from "@/lib/loja/config";

export default async function Lead({ params }: { params: Promise<{ id: string }> }) {
  const l = await exigirLojista();
  const { id } = await params;
  const lead = await prisma.lojaLead.findFirst({ where: { id, clientId: l.clientId }, include: { mensagens: { orderBy: { criadoEm: "asc" }, take: 300 } } });
  if (!lead || (!l.ehDono && lead.vendedorId && lead.vendedorId !== l.id)) notFound();
  if (lead.naoLidas) await prisma.lojaLead.update({ where: { id }, data: { naoLidas: 0 } });
  const vendedores = l.ehDono ? await prisma.lojista.findMany({ where: { clientId: l.clientId, ativo: true }, select: { id: true, nome: true } }) : null;
  const { etapas } = await configDaLoja(l.clientId);
  const local = (d: Date | null) => (d ? new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 16) : "");
  return (
    <CascaDaLoja>
      <TopoDaTela titulo={lead.nome} sub={[ORIGENS[lead.origem] ?? lead.origem, lead.telefone ? `+${lead.telefone}` : null].filter(Boolean).join(" · ")} acao={<div className="flex gap-3 shrink-0"><Link href={`/loja/conversas/${lead.id}`} className="text-sm bg-yellow-400 text-[#090B0D] font-medium rounded-lg px-4 py-2">Abrir chat</Link><Link href="/loja/crm" className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-white self-center">← Funil</Link></div>} />
      <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-5">
        <TelaDoLead
          id={lead.id} telefone={lead.telefone} etapa={lead.etapa} carro={lead.carroInteresse ?? ""} valor={lead.valorCents ? String(lead.valorCents / 100) : ""} prox={local(lead.proximoContato)}
          msgs={lead.mensagens.map((m) => ({ id: m.id, de: m.de, texto: m.texto, via: m.via, hora: m.criadoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) }))}
          analise={lead.analiseIa && Array.isArray((lead.analiseIa as { erros?: unknown }).erros) ? (lead.analiseIa as never) : null} vendedores={vendedores} vendedorId={lead.vendedorId} etapas={etapas}
        />
        <FichaDoCliente id={lead.id} ficha={(lead.ficha as Record<string, unknown>) ?? {}} nota={lead.nota} notaMotivo={lead.notaMotivo} />
      </div>
    </CascaDaLoja>
  );
}
