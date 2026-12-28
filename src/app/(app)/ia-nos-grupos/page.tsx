import Link from "next/link";
import { EyeOff, MessageCircle, Sparkles } from "lucide-react";
import { requireModuleAccess } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { sugestoesDaCarteira } from "@/lib/inteligencia/sugestoes-da-carteira";
import { avisoDoDia, ROTULO_DO_ASSUNTO, TRAVAS, type AvisoNoGrupo } from "@/lib/ia-no-grupo/avisos";

// IA nos grupos — a PRÉVIA: o que ela diria hoje em cada grupo, com os dados de verdade. Nada é enviado.
//
// Vem antes do envio de propósito. Mensagem que a loja não pediu, num grupo de cliente, precisa ser lida pela
// equipe por alguns dias antes de sair sozinha. O envio entra depois, com registro do que foi dito (é ele que
// faz valer o "não repetir em 7 dias") e liga e desliga por loja.

export const metadata = { title: "IA nos grupos" };

export default async function IaNosGruposPage() {
  const user = await requireModuleAccess("gestao-contas");
  const agora = new Date();
  const { lojas, semEstoque } = await sugestoesDaCarteira(user, { agora });

  const avisos = lojas.map((l) => avisoDoDia(l.sugestoes, [], agora)).filter((a): a is AvisoNoGrupo => a !== null);
  const comGrupo = new Set(
    (await prisma.client.findMany({ where: { id: { in: avisos.map((a) => a.lojaId) }, whatsappGrupoId: { not: null } }, select: { id: true } })).map((c) => c.id),
  );

  return (
    <div className="flex flex-col gap-6 max-w-4xl pb-20 md:pb-0">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">IA nos grupos</h1>
        <p className="text-foreground-muted mt-1">O que ela falaria hoje em cada loja, sem ninguém chamar</p>
      </div>

      <div className="rounded-2xl bg-accent/20 dark:bg-accent/10 p-5 flex items-start gap-4">
        <EyeOff size={20} className="shrink-0 mt-0.5 text-accent-texto" aria-hidden />
        <div className="text-sm">
          <p className="font-semibold">Modo teste: nada é enviado</p>
          <p className="mt-1 text-foreground-muted">
            Leia as mensagens e veja se você mandaria. Quando ligar, ela vai mandar no máximo {TRAVAS.porDia} por loja por dia, de segunda a
            sexta, das {TRAVAS.horaInicial}h às {TRAVAS.horaFinal}h, e não repete o mesmo carro antes de {TRAVAS.repetirAposDias} dias.
          </p>
        </div>
      </div>

      {avisos.length === 0 ? (
        <section className="rounded-2xl border border-border bg-surface p-10 text-center">
          <Sparkles size={32} className="mx-auto text-accent-texto" />
          <p className="mt-3 text-lg font-semibold">Hoje ela ficaria quieta</p>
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
              <p className="mt-3 text-sm text-foreground-muted">Por quê: {a.motivo}</p>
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
