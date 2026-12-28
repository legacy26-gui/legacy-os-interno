import { NextResponse } from "next/server";
import { rodarEquipeDeIa } from "@/lib/equipe-ia/robo";

// A porta do agendador pra equipe de IA puxar assunto (ver vercel.json e src/lib/equipe-ia/robo.ts).
// Com CRON_SECRET, só o agendador da Vercel entra. Sem ele a rota aceita, na mesma régua das outras rotinas: ela não devolve
// conteúdo, só age com os avisos ligados pelo dono, de manhã, e uma vez por dia.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (segredo && req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ ok: false, motivo: "segredo-invalido" }, { status: 401 });
  try {
    const r = await rodarEquipeDeIa();
    console.log("[equipe-ia] rotina:", JSON.stringify(r));
    return NextResponse.json({ ok: true, ...r });
  } catch (erro) {
    console.error("[equipe-ia] rotina falhou", erro);
    return NextResponse.json({ ok: false, motivo: "erro-interno" }, { status: 500 });
  }
}
