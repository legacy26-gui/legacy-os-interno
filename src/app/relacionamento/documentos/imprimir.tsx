"use client";

export function Imprimir() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-11 px-5 rounded-xl font-semibold bg-[#FFD000] text-black hover:brightness-105">
      Imprimir ou salvar em PDF
    </button>
  );
}
