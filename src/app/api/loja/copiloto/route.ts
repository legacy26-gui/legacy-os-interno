import { NextResponse } from "next/server";
import { exigirLojista } from "@/lib/loja/sessao";
import { perguntarAoFalcao } from "@/lib/loja/falcao-ia";

// A pergunta pra Áquila, por uma rota comum e não por Server Action: o Next faz as Server Actions uma de cada vez e segura a
// troca de página até a última voltar. Com a IA pensando, o app inteiro ficava preso.

export const maxDuration = 90;

type Msg = { de: "eu" | "falcao"; texto: string };

export async function POST(req: Request) {
  const l = await exigirLojista(); // sem sessão, redireciona pro login (quem chamou percebe pelo `redirected`)
  const c = (await req.json().catch(() => null)) as { pergunta?: unknown; historico?: unknown } | null;
  const pergunta = typeof c?.pergunta === "string" ? c.pergunta.trim().slice(0, 800) : "";
  if (!pergunta) return NextResponse.json({ erro: "Escreva a pergunta." }, { status: 400 });
  const historico = (Array.isArray(c?.historico) ? c.historico : [])
    .filter((m): m is Msg => !!m && (m.de === "eu" || m.de === "falcao") && typeof m.texto === "string")
    .slice(-6)
    .map((m) => ({ de: m.de, texto: m.texto.slice(0, 3000) }));
  try {
    return NextResponse.json({ resposta: await perguntarAoFalcao({ clientId: l.clientId, ehDono: l.ehDono, nome: l.nome, pergunta, historico, canal: "painel" }) });
  } catch (e) {
    console.error("[aquila copiloto]", e);
    return NextResponse.json({ erro: "Não consegui responder agora. Tente de novo." }, { status: 502 });
  }
}
