import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirLojista } from "@/lib/loja/sessao";
import { CascaDaLoja } from "../../casca";
import { ListaDeConversas } from "../lista";
import { Chat } from "./chat";

export const metadata = { title: "Conversa — Legacy One" };

export default async function Conversa({ params }: { params: Promise<{ id: string }> }) {
  const l = await exigirLojista();
  const { id } = await params;
  const lead = await prisma.lojaLead.findFirst({ where: { id, clientId: l.clientId }, include: { vendedor: { select: { nome: true } } } });
  if (!lead || (!l.ehDono && lead.vendedorId && lead.vendedorId !== l.id)) notFound();
  const carros = await prisma.estoqueCarro.findMany({ where: { clientId: l.clientId, sumiuEm: null }, orderBy: { primeiraVezEm: "desc" }, take: 150, select: { id: true, titulo: true, precoCents: true, foto: true, anoModelo: true, url: true } });
  return (
    <CascaDaLoja>
      <div className="lg:grid lg:grid-cols-[380px_minmax(0,1fr)] h-[calc(100dvh-5rem)] lg:h-dvh">
        <div className="hidden lg:block h-full border-r border-zinc-200 dark:border-zinc-800 min-h-0"><ListaDeConversas l={l} ativo={id} /></div>
        <Chat
          id={lead.id} nome={lead.nome} telefone={lead.telefone} carro={lead.carroInteresse ?? ""} valorCents={lead.valorCents ?? 0}
          vendedor={lead.vendedor?.nome.split(" ")[0] ?? null} eu={l.nome.split(" ")[0]}
          carros={carros.map((c) => ({ id: c.id, titulo: c.titulo, precoCents: c.precoCents, foto: c.foto?.startsWith("https://") ? c.foto : null, ano: c.anoModelo, url: c.url }))}
          semDono={!l.ehDono && (!lead.vendedorId || lead.etapa === "novo")}
        />
      </div>
    </CascaDaLoja>
  );
}
