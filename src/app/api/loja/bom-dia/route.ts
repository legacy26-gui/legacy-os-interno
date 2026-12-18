import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { bomDiaDoDono } from "@/lib/loja/bom-dia";
import { enviarTexto } from "@/lib/whatsapp/zapi";

// Cron da manhã (8h40, seg a sáb): o "bom dia" do Falcão pra cada dono de loja com WhatsApp cadastrado no app.
// Uma vez por dia só (trava em robo_execucoes), mesmo que a rota seja chamada de novo.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET?.trim();
  if (segredo && req.headers.get("authorization") !== `Bearer ${segredo}`) return NextResponse.json({ ok: false }, { status: 401 });
  const dia = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
  const trava = `loja-bom-dia:${dia}`;
  try { await prisma.roboExecucao.create({ data: { nome: trava } }); } catch { return NextResponse.json({ ok: true, pulou: "ja-mandou-hoje" }); }
  const donos = await prisma.lojista.findMany({ where: { ativo: true, papel: "dono", whatsapp: { not: null } }, select: { nome: true, whatsapp: true, clientId: true } });
  let enviados = 0;
  for (const d of donos) {
    const tel = d.whatsapp!.replace(/\D/g, "");
    if (tel.length < 10) continue;
    try {
      const r = await enviarTexto(tel.length <= 11 ? `55${tel}` : tel, await bomDiaDoDono(d.clientId, d.nome));
      if (r.ok) enviados++;
    } catch (e) { console.error("[loja bom-dia]", d.clientId, e); }
  }
  return NextResponse.json({ ok: true, donos: donos.length, enviados });
}
