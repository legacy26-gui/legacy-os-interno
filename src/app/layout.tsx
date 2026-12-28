import type { Metadata, Viewport } from "next";
import { Geist_Mono, Sora } from "next/font/google";
import { ThemeScript } from "@/components/theme-script";
import { PwaSetup } from "@/components/pwa-setup";
import "./globals.css";

// Sora é a letra da Legacy, a mesma dos vídeos e das artes.
const sora = Sora({
  variable: "--font-sora",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Legacy OS",
  description: "Sistema interno da Legacy Digital",
  applicationName: "Legacy OS",
  appleWebApp: {
    capable: true,
    title: "Legacy OS",
    // "default" deixa o iPhone reservar a barra de status e escolher a cor do
    // relógio. Com "black-translucent" a página subia por baixo do relógio e,
    // no tema claro, o relógio ficava branco em fundo branco.
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#111114",
  // Evita zoom involuntário ao focar campos no celular e respeita o notch.
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${sora.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <ThemeScript />
        {/* O Next emite só o nome padronizado (mobile-web-app-capable); iPhones
            mais antigos ainda dependem do prefixo apple- pra abrir em tela cheia. */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
        <PwaSetup />
      </body>
    </html>
  );
}
