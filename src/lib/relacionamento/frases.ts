import { dobrar } from "@/lib/datas-da-conversa";

// Legacy Relationship pelo WhatsApp: reconhece as frases do relacionamento (puro, testável).
export type FraseRel = "intervencao" | "oportunidade" | "indicacao" | "ligacao" | "agendar" | "resolvido";

export function qualFraseRel(texto: string): FraseRel | null {
  const original = texto.trim();
  if (!original || original.length > 1500 || /\?\s*$/.test(original)) return null;
  const t = dobrar(original).replace(/\s+/g, " ");
  if (/^\W*(resolvido|resolvi|problema resolvido)\s+(na|no|da|do|com)\b/.test(t)) return "resolvido";
  if (/^\W*(problema|intervencao|reclamacao)\b/.test(t)) return "intervencao";
  if (/^\W*oportunidade\b/.test(t)) return "oportunidade";
  if (/^\W*(indicacao|indicaram|indicou)\b/.test(t)) return "indicacao";
  if (/^\W*(agendar|agenda|marcar|marca|marquei|agendei)\s+(uma\s+|a\s+)?(visita|ligacao|retorno|reuniao)\b/.test(t)) return "agendar";
  if (/^\W*(liguei|ligamos|falei por telefone|fiz (a |uma )?ligacao)\b/.test(t)) return "ligacao";
  return null;
}

/** O texto depois do primeiro ":" (ou tudo, sem o comando). */
export function corpoDaFrase(texto: string): string {
  const i = texto.indexOf(":");
  return (i >= 0 ? texto.slice(i + 1) : texto).trim();
}

/** "satisfeito"/"nota 4"/"satisfação 2" → 1..5. */
export function satisfacaoDaFrase(texto: string): number | null {
  const t = dobrar(texto);
  const n = t.match(/\b(?:nota|satisfacao)\s*(\d)\b/);
  if (n && +n[1] >= 1 && +n[1] <= 5) return +n[1];
  if (/\b(insatisfeit|bravo|chateado|irritado|reclamando)/.test(t)) return 2;
  if (/\b(muito satisfeit|feliz|elogiou|amando)/.test(t)) return 5;
  if (/\bsatisfeit/.test(t)) return 4;
  return null;
}

/** "indicação: loja Auto X, dono João, 11 99999-0000, cidade Campinas, indicada pela Vilela". */
export function lerIndicacao(texto: string) {
  const corpo = corpoDaFrase(texto);
  const pega = (re: RegExp) => corpo.match(re)?.[1]?.trim().replace(/[.,;]+$/, "") || undefined;
  const tel = corpo.match(/(\+?\d[\d\s().-]{7,}\d)/)?.[1]?.replace(/\D/g, "");
  return {
    lojaIndicada: pega(/\bloja\s*:?\s*([^,;\n]+)/i) ?? corpo.split(/[,;\n]/)[0]?.trim(),
    dono: pega(/\b(?:dono|dona|proprietari[oa])\s*:?\s*([^,;\n\d]+)/i),
    telefone: tel && tel.length >= 8 ? tel : undefined,
    cidade: pega(/\bcidade\s*:?\s*([^,;\n]+)/i) ?? pega(/\bem\s+([A-ZÀ-Ú][^,;\n]+)/),
    indicadaPor: pega(/\bindicad[ao]\s+(?:pel[ao]|por)\s+([^,;\n]+)/i),
  };
}
