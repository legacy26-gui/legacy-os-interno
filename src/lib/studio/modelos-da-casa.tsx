/* eslint-disable @next/next/no-img-element -- quem lê este JSX é o Satori, no servidor. Ver a rota da arte. */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactElement } from "react";
import type { Janela } from "./foto-inteira";
import type { ModeloDaCasa } from "./layouts";

// Os três modelos que a equipe da Legacy já fazia à mão (dez/2026), agora desenhados pelo sistema:
//
//   linha:   texto em cima, fio da cor da loja, preço com barra lateral (a arte da Car7)
//   selo:    texto embaixo, preço num selo inclinado na cor da loja, contatos no pé (a da R2)
//   moldura: texto em cima com a logo à direita, preço numa moldura inclinada (a da Auto PG)
//
// A regra que vale pros três: o que falta SOME com o separador dele. Fio sobrando ao lado do ano é a marca de arte apressada.

export interface DadosDaArte {
  marca: string | null;
  modelo: string;
  versao: string | null;
  itens: string[];
  preco: string | null;
  precoDe: string | null;
  chamada: string | null;
  loja: string;
  logo: string | null;
  telefone: string | null;
  endereco: string | null;
}

interface Cores {
  primaria: string;
  fundo: string;
  texto: string;
}

export const FONTES_DA_CASA = [
  { arquivo: "Light", weight: 300, style: "normal" },
  { arquivo: "Medium", weight: 500, style: "normal" },
  { arquivo: "ExtraBold", weight: 800, style: "normal" },
  { arquivo: "MediumItalic", weight: 500, style: "italic" },
  { arquivo: "ExtraBoldItalic", weight: 800, style: "italic" },
] as const;

export const lerFontes = () =>
  Promise.all(FONTES_DA_CASA.map(async (f) => ({ name: "Montserrat", data: await readFile(join(process.cwd(), "assets", `Montserrat-${f.arquivo}.ttf`)), weight: f.weight, style: f.style })));

/** Onde o carro mora em cada modelo. O Instagram cobre o alto e o pé do story, então ali só vai fundo. */
export function janelaDaFoto(modelo: ModeloDaCasa, story: boolean): Janela {
  if (modelo === "selo") return story ? { centro: 660, topo: 260, fim: 1090 } : { centro: 400, topo: 0, fim: 900 };
  if (story) return { centro: 1040, topo: 560, fim: 1520 };
  // O Linha tem a ficha mais baixa (logo, nome, fio e ficha empilhados), então o carro desce junto.
  return modelo === "linha" ? { centro: 650, topo: 235, fim: 1080 } : { centro: 565, topo: 150, fim: 1080 };
}

/** Largura média da letra maiúscula, medida na própria fonte: dá pra saber se cabe sem desenhar duas vezes. */
const larguraDe = (t: string, corpo: number, peso = 0.71) => t.length * corpo * peso;
const caber = (t: string, corpo: number, espaco: number, minimo: number, peso?: number) => Math.max(minimo, Math.min(corpo, Math.floor((corpo * espaco) / Math.max(1, larguraDe(t, corpo, peso)))));

/** Quebra a ficha em linhas que cabem, sem deixar separador no fim da linha. */
export function linhasDaFicha(itens: string[], corpo: number, espaco: number): string[][] {
  const linhas: string[][] = [[]];
  let usado = 0;
  for (const i of itens) {
    const l = larguraDe(i, corpo, 0.585) + 45; // caixa mista é mais estreita que maiúscula
    if (usado + l > espaco + 46 && linhas.at(-1)!.length) {
      linhas.push([]);
      usado = 0;
    }
    linhas.at(-1)!.push(i);
    usado += l;
  }
  // Um item sozinho na última linha parece sobra: desce mais um pra acompanhar.
  const ultima = linhas.at(-1)!;
  const anterior = linhas.at(-2);
  if (ultima.length === 1 && anterior && anterior.length > 2) ultima.unshift(anterior.pop()!);
  return linhas;
}

/** O maior corpo em que a ficha cabe em duas linhas. Diminuir a letra é melhor que sumir com a quilometragem. */
function corpoDaFicha(itens: string[], corpo: number, espaco: number): number {
  let c = corpo;
  while (c > 18 && linhasDaFicha(itens, c, espaco).length > 2) c--;
  return c;
}

/** Preto ou branco em cima da cor da loja, o que der pra ler. */
export function tintaSobre(cor: string): string {
  const h = cor.slice(1).replace(/^(.)(.)(.)$/, "$1$1$2$2$3$3");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#0A0A0A" : "#FFFFFF";
}

function Ficha({ itens, corpo: maior, espaco, cor, texto, ponto }: { itens: string[]; corpo: number; espaco: number; cor: string; texto: string; ponto?: boolean }) {
  const corpo = corpoDaFicha(itens, maior, espaco);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {linhasDaFicha(itens, corpo, espaco).map((linha, n) => (
        <div key={n} style={{ display: "flex", alignItems: "center", marginTop: n ? Math.round(corpo * 0.55) : 0 }}>
          {linha.map((t, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", fontSize: corpo, fontWeight: 500, color: texto, lineHeight: 1.2 }}>
              {i > 0 && (ponto ? <div style={{ display: "flex", width: 9, height: 9, borderRadius: 9, backgroundColor: cor, margin: "0 17px" }} /> : <div style={{ display: "flex", width: 3, height: Math.round(corpo * 0.95), backgroundColor: cor, margin: "0 21px" }} />)}
              {t}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Logo({ d, altura, max, aDireita }: { d: DadosDaArte; altura: number; max: number; aDireita?: boolean }) {
  // Sem logo cadastrada vai o nome escrito. Nunca uma logo inventada.
  if (!d.logo) return <div style={{ display: "flex", fontSize: caber(d.loja, 40, max, 20), fontWeight: 800, color: "#fff" }}>{d.loja.toUpperCase()}</div>;
  return <img src={d.logo} alt="" width={max} height={altura} style={{ objectFit: "contain", objectPosition: aDireita ? "right center" : "left center" }} />;
}

/** Marca, modelo e versão. A versão divide a linha com o modelo quando cabe; senão desce. */
function Nome({ d, cor, espaco, corpo, versaoEmbaixo }: { d: DadosDaArte; cor: Cores; espaco: number; corpo: number; versaoEmbaixo?: boolean }) {
  const modelo = d.modelo.toUpperCase();
  const versao = d.versao?.toUpperCase() ?? "";
  const junto = !versaoEmbaixo && !!versao && larguraDe(modelo, corpo * 0.8) + larguraDe(versao, corpo * 0.8, 0.68) + 24 <= espaco;
  const tam = junto ? Math.min(corpo, Math.floor((corpo * (espaco - 24)) / (larguraDe(modelo, corpo) + larguraDe(versao, corpo, 0.68)))) : caber(modelo, corpo, espaco, 40);
  const pequena = Math.round(tam * 0.56);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {d.marca && <div style={{ display: "flex", fontSize: Math.round(corpo * 0.42), fontWeight: 500, color: cor.texto, letterSpacing: 5, lineHeight: 1.2 }}>{d.marca.toUpperCase()}</div>}
      <div style={{ display: "flex", alignItems: "baseline", lineHeight: 1.1, color: cor.texto }}>
        <div style={{ display: "flex", fontSize: tam, fontWeight: 800, letterSpacing: -1 }}>{modelo}</div>
        {junto && <div style={{ display: "flex", fontSize: tam, fontWeight: 300, marginLeft: 22, letterSpacing: -1 }}>{versao}</div>}
      </div>
      {!junto && versao && <div style={{ display: "flex", fontSize: caber(versao, pequena, espaco, 24, 0.68), fontWeight: 300, color: cor.texto, lineHeight: 1.25 }}>{versao}</div>}
    </div>
  );
}

const Riscado = ({ d, corpo }: { d: DadosDaArte; corpo: number }) => (d.precoDe ? <div style={{ display: "flex", fontSize: corpo, fontWeight: 500, color: "#fff", opacity: 0.8 }}>de&nbsp;<span style={{ textDecoration: "line-through" }}>{d.precoDe}</span></div> : null);
const Chamada = ({ d, cor, corpo }: { d: DadosDaArte; cor: Cores; corpo: number }) => (d.chamada ? <div style={{ display: "flex", fontSize: corpo, fontWeight: 800, color: tintaSobre(cor.primaria), backgroundColor: cor.primaria, borderRadius: 10, padding: "9px 18px" }}>{d.chamada}</div> : null);

export function desenharModelo(modelo: ModeloDaCasa, o: { d: DadosDaArte; cor: Cores; foto: string; largura: number; altura: number }): ReactElement {
  const { d, cor, largura, altura } = o;
  const story = altura > largura;
  const k = story ? 1.12 : 1;
  const px = (n: number) => Math.round(n * k);
  const espaco = largura - 160;
  /** Escurece onde mora o texto, mesmo com foto clara. No story o texto não encosta na foto, então não precisa. */
  const veu = (lado: "top" | "bottom", h: number) => !story && <div style={{ position: "absolute", left: 0, right: 0, [lado]: 0, height: h, display: "flex", backgroundImage: `linear-gradient(to ${lado === "top" ? "bottom" : "top"}, ${cor.fundo}F5 0%, ${cor.fundo}D9 58%, ${cor.fundo}00 100%)` }} />;
  const base = (filhos: ReactElement) => (
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: cor.fundo, fontFamily: "Montserrat" }}>
      <img src={o.foto} alt="" width={largura} height={altura} style={{ position: "absolute", top: 0, left: 0 }} />
      {filhos}
    </div>
  );
  const contatos = [d.telefone, d.endereco].filter((x): x is string => !!x);
  const Contatos = ({ corpo }: { corpo: number }) => (contatos.length ? <Ficha itens={contatos} corpo={Math.min(corpo, Math.floor((corpo * espaco) / (contatos.reduce((n, c) => n + larguraDe(c, corpo, 0.6), 0) + 46)))} espaco={9999} cor={cor.primaria} texto={cor.texto} /> : null);

  if (modelo === "linha") {
    return base(
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        {veu("top", 400)}
        {veu("bottom", 300)}
        <div style={{ position: "absolute", top: story ? 250 : 46, left: 80, right: 80, display: "flex", flexDirection: "column" }}>
          <Logo d={d} altura={px(76)} max={360} />
          <div style={{ display: "flex", marginTop: px(24) }}><Nome d={d} cor={cor} espaco={espaco} corpo={px(76)} /></div>
          <div style={{ display: "flex", height: 6, marginTop: px(12), marginBottom: px(16), backgroundImage: `linear-gradient(to right, ${cor.primaria} 70%, ${cor.primaria}00 100%)` }} />
          <Ficha itens={d.itens} corpo={px(27)} espaco={espaco} cor={cor.primaria} texto={cor.texto} />
        </div>
        <div style={{ position: "absolute", left: 56, bottom: story ? 350 : 52, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <Chamada d={d} cor={cor} corpo={px(24)} />
          {d.preco && (
            <div style={{ display: "flex", marginTop: 16, borderLeft: `8px solid ${cor.primaria}`, paddingLeft: 22, flexDirection: "column" }}>
              <Riscado d={d} corpo={px(28)} />
              <div style={{ display: "flex", fontSize: px(80), fontWeight: 800, color: cor.texto, letterSpacing: -2, lineHeight: 1.1 }}>{d.preco}</div>
            </div>
          )}
          {contatos.length > 0 && <div style={{ display: "flex", marginTop: 20 }}><Contatos corpo={px(22)} /></div>}
        </div>
      </div>,
    );
  }

  if (modelo === "selo") {
    const tinta = tintaSobre(cor.primaria);
    const pePrecisa = contatos.length ? px(96) : 40;
    return base(
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        {veu("bottom", 480)}
        <div style={{ position: "absolute", top: story ? 300 : 44, left: 60, display: "flex" }}>{d.logo ? <Logo d={d} altura={px(84)} max={340} /> : null}</div>
        <div style={{ position: "absolute", left: 70, right: 60, bottom: (story ? 290 : 0) + pePrecisa, display: "flex", flexDirection: story ? "column" : "row", alignItems: story ? "flex-start" : "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column", width: story ? espaco : 500 }}>
            <Nome d={d} cor={cor} espaco={story ? espaco : 480} corpo={px(88)} versaoEmbaixo />
            <div style={{ display: "flex", height: 6, margin: `${px(12)}px 0 ${px(14)}px`, backgroundColor: cor.primaria }} />
            <Ficha itens={d.itens} corpo={px(27)} espaco={story ? espaco : 500} cor={cor.primaria} texto={cor.texto} ponto />
          </div>
          <div style={{ display: "flex", flexDirection: story ? "row-reverse" : "column", alignItems: story ? "center" : "flex-end", marginTop: story ? 14 : 0 }}>
            <Chamada d={d} cor={{ ...cor, primaria: cor.texto }} corpo={px(24)} />
            {d.preco && (
              <div style={{ display: "flex", flexDirection: "column", position: "relative", padding: `${px(20)}px ${px(40)}px`, marginTop: 16, marginLeft: story ? 12 : 0, marginRight: story ? 34 : 0 }}>
                <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", transform: "skewX(-12deg)", borderRadius: 20, border: "3px solid rgba(255,255,255,0.85)", backgroundColor: cor.primaria, backgroundImage: "linear-gradient(to bottom, rgba(0,0,0,0) 35%, rgba(0,0,0,0.32) 100%)" }} />
                {d.precoDe && <div style={{ display: "flex", fontSize: px(24), color: tinta, fontWeight: 500 }}>de&nbsp;<span style={{ textDecoration: "line-through" }}>{d.precoDe}</span></div>}
                <div style={{ display: "flex", fontSize: caber(d.preco, px(70), story ? 700 : 350, 40, 0.6), fontWeight: 800, fontStyle: "italic", color: tinta, letterSpacing: -2, lineHeight: 1.15 }}>{d.preco}</div>
              </div>
            )}
          </div>
        </div>
        {contatos.length > 0 && <div style={{ position: "absolute", left: 0, right: 0, bottom: story ? 300 : 36, display: "flex", justifyContent: "center" }}><Contatos corpo={px(24)} /></div>}
      </div>,
    );
  }

  return base(
    <div style={{ display: "flex", position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      {veu("top", 370)}
      {veu("bottom", 290)}
      {story && <div style={{ position: "absolute", top: 240, left: 60, display: "flex" }}><Logo d={d} altura={120} max={380} /></div>}
      <div style={{ position: "absolute", top: story ? 400 : 56, left: 56, right: 56, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", borderLeft: `9px solid ${cor.primaria}`, paddingLeft: 32 }}><Nome d={d} cor={cor} espaco={story ? 900 : 610} corpo={px(64)} /></div>
          {!story && <Logo d={d} altura={112} max={280} aDireita />}
        </div>
        <div style={{ display: "flex", marginTop: story ? 26 : 10, marginLeft: 41 }}><Ficha itens={d.itens} corpo={px(27)} espaco={espaco - 20} cor={cor.primaria} texto={cor.texto} /></div>
      </div>
      <div style={{ position: "absolute", left: 62, bottom: story ? 350 : 46, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        <Chamada d={d} cor={cor} corpo={px(24)} />
        {d.preco && (
          <div style={{ display: "flex", flexDirection: "column", position: "relative", padding: `${px(18)}px ${px(48)}px ${px(16)}px`, marginTop: 18 }}>
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", transform: "skewX(-12deg)", borderRadius: 22, border: `4px solid ${cor.primaria}`, backgroundColor: `${cor.fundo}E6` }} />
            <div style={{ display: "flex", fontSize: px(27), fontWeight: 500, fontStyle: "italic", color: cor.texto }}>{d.precoDe ? <span style={{ display: "flex" }}>de&nbsp;<span style={{ textDecoration: "line-through" }}>{d.precoDe}</span>&nbsp;por</span> : "Por apenas"}</div>
            <div style={{ display: "flex", fontSize: px(80), fontWeight: 800, fontStyle: "italic", color: cor.texto, letterSpacing: -2, lineHeight: 1.1 }}>{d.preco}</div>
          </div>
        )}
        {contatos.length > 0 && <div style={{ display: "flex", marginTop: 20 }}><Contatos corpo={px(22)} /></div>}
      </div>
    </div>,
  );
}
