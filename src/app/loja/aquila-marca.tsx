/** A águia da Áquila, na cor do texto em volta (como um ícone). */
export function IconeDaAquila({ size = 20, className = "" }: { size?: number; strokeWidth?: number; className?: string }) {
  const mascara = "url(/loja/aquila.webp) center / contain no-repeat";
  return <span aria-hidden className={`inline-block shrink-0 bg-current ${className}`} style={{ width: size, height: size, mask: mascara, WebkitMask: mascara }} />;
}
