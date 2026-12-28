/** O nome Legacy One: branco no escuro, preto no claro. Quem troca é a classe do tema, então não pisca ao abrir. */
export function LogoLegacyOne({ className = "" }: { className?: string }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loja/legacy-one-claro.webp" alt="Legacy One" className={`dark:hidden ${className}`} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loja/legacy-one.webp" alt="Legacy One" className={`hidden dark:block ${className}`} />
    </>
  );
}
