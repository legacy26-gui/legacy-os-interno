import { Inter, Montserrat } from "next/font/google";

// Legacy One — identidade "Legacy — A Evolução". Fontes e tokens valem só pro app da loja (/loja): o sistema interno
// segue com o tema dele. Tokens em globals.css (bloco .lo); peças prontas em ./ui.tsx.
const inter = Inter({ subsets: ["latin"], variable: "--font-lo-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--font-lo-titulo", display: "swap" });

// Tema da loja: escuro por padrão; o claro fica guardado no aparelho ("loja-tema"). Roda antes da pintura.
const TEMA = `(function(){try{var t=localStorage.getItem("loja-tema");document.documentElement.classList.toggle("dark",t!=="claro")}catch(e){document.documentElement.classList.add("dark")}})();`;

export default function LayoutDaLoja({ children }: { children: React.ReactNode }) {
  return (
    <div className={`lo ${inter.variable} ${montserrat.variable}`}>
      <script dangerouslySetInnerHTML={{ __html: TEMA }} />
      {children}
    </div>
  );
}
