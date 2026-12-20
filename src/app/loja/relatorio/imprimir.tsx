"use client";

export function Imprimir() {
  return <button onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-yellow-400 text-[#090B0D] text-sm font-semibold">Baixar PDF</button>;
}
