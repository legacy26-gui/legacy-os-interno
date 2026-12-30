import Link from "next/link";
import { EyeOff, MessageCircle, Sparkles } from "lucide-react";
import type { PessoaDaCasa } from "@/lib/carteira";
import { prisma } from "@/lib/prisma";
import { sugestoesDaCarteira } from "@/lib/inteligencia/sugestoes-da-carteira";
import { avisoDoDia, ROTULO_DO_ASSUNTO, type AvisoNoGrupo } from "@/lib/ia-no-grupo/avisos";
import { CopiarMensagem } from "./copiar";

// As mensagens prontas do dia, uma por loja, com os dados de verdade. O sistema NÃO envia: a gestora copia, ajusta do
// jeito dela e manda. A loja contratou a Legacy, e o relacionamento é da equipe (decisão do Guilherme, 30/12/2026).

export async function Grupos({ user }: { user: PessoaDaCasa }) {
  const agora = new Date();
  const { lojas, semEstoque } = await sugestoesDaCarteira(user, { agora });

  const avisos = lojas.map((l) => avisoDoDia(l.sugestoes, [], agora)).filter((a): a is AvisoNoGrupo => a !== null);
  const comGrupo = new Set(
    (await prisma.client.findMany({ where: { id: { in: avisos.map((a) => a.lojaId) }, whatsappGrupoId: { not: null } }, select: { id: true } })).map((c) => c.id),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-2xl bg-accent/20 dark:bg-accent/10 p-5 flex items-start gap-4">
        <EyeOff size={20} className="shrink-0 mt-0.5 text-accent-texto" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">Quem manda é você. O sistema não envia nada.</p>
          <p className="mt-1 text-foreground-muted">Copie, ajuste do seu jeito e mande no grupo da loja. É uma sugestão por loja, a mais importante de hoje.</p>
        </div>
      </div>

      {avisos.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-10 text-center">
          <Sparkles size={32} className="mx-auto text-accent-texto" />
          <p className="mt-3 text-lg font-semibold">Nenhuma mensagem para hoje</p>
          <p className="text-sm text-foreground-muted mt-1">Nenhuma loja tem carro para pausar, trocar ou pedir vídeo.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-4">
          {avisos.map((a) => (
            <li key={a.lojaId} className="rounded-2xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link href={`/meta-ads/${a.lojaId}`} className="font-semibold hover:text-accent-texto">{a.loja}</Link>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-accent/20 text-accent-texto">
                  <MessageCircle size={13} aria-hidden /> {ROTULO_DO_ASSUNTO[a.assunto]}
                </span>
                {!comGrupo.has(a.lojaId) && <span className="text-xs text-foreground-muted">sem grupo cadastrado</span>}
              </div>
              <p className="mt-4 rounded-2xl rounded-tl-md bg-surface-muted px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line max-w-xl">
                <ComNegrito texto={a.texto} />
              </p>
              <p className="mt-3 mb-4 text-sm text-foreground-muted">Por quê: {a.motivo}</p>
              <CopiarMensagem texto={a.texto} />
            </li>
          ))}
        </ul>
      )}

      {semEstoque.length > 0 && (
        <p className="text-sm text-foreground-muted">
          {semEstoque.length} {semEstoque.length === 1 ? "loja está fora porque o site dela não está ligado" : "lojas estão fora porque o site delas não está ligado"} em{" "}
          <Link href="/inteligencia-comercial/estoque" className="font-semibold text-accent-texto hover:underline">Estoque</Link>. Sem o site, a IA não sabe quais carros a loja tem.
        </p>
      )}
    </div>
  );
}

/** O *negrito* do WhatsApp, desenhado como a loja veria. */
function ComNegrito({ texto }: { texto: string }) {
  return texto.split(/\*([^*]+)\*/g).map((parte, i) => (i % 2 ? <strong key={i}>{parte}</strong> : parte));
}
