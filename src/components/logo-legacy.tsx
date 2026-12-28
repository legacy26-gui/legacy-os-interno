import Image from "next/image";

// A logo da Legacy. Duas imagens porque a original é branca: no tema claro ela some.
// As duas vão no HTML e quem escolhe é o CSS (`dark:`) — o servidor não sabe o tema de quem está abrindo.
export function LogoLegacy({ className = "h-16 w-auto" }: { className?: string }) {
  return (
    <>
      <Image src="/logo-legacy-claro.png" alt="Legacy Digital" width={544} height={265} priority className={`${className} dark:hidden`} />
      <Image src="/logo-legacy-escuro.png" alt="Legacy Digital" width={544} height={265} priority className={`${className} hidden dark:block`} />
    </>
  );
}
