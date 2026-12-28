import sharp from "sharp";

// A foto do carro nos modelos da casa: entra INTEIRA, na largura da arte, e se dissolve na cor de fundo em cima e embaixo.
//
// É o que as artes feitas à mão mostram: o carro aparece de para-choque a para-choque e o texto mora no escuro, fora dele.
// Cortar pra preencher o quadrado (o que os outros layouts fazem) decepa a traseira de toda foto deitada. A foto original nunca é
// redesenhada nem recortada do fundo: carro anunciado tem que ser o carro que está no pátio.

export interface Janela {
  /** O miolo do carro, em pontos a partir do topo. */
  centro: number;
  /** A foto não passa destes limites, mesmo sendo alta. */
  topo: number;
  fim: number;
}

const ESFUMADO = 150;

export async function fotoInteira(bytes: Buffer, largura: number, altura: number, janela: Janela, fundo: string): Promise<string> {
  const reta = await sharp(bytes, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
  const natural = Math.round((largura * reta.info.height) / reta.info.width);
  const cabe = janela.fim - janela.topo;
  const h = Math.min(natural, cabe);
  const y = Math.round(Math.min(janela.fim - h, Math.max(janela.topo, janela.centro - h / 2)));

  // Foto mais alta que a janela perde só em cima e embaixo, onde ficam teto e chão.
  const foto = await sharp(reta.data).resize(largura, h, { fit: "cover", position: natural > cabe ? sharp.strategy.attention : "centre" }).toBuffer();
  // Encostada na borda da arte não há o que dissolver.
  const emCima = y > 0 ? ESFUMADO : 0;
  const embaixo = y + h < altura ? ESFUMADO : 0;
  const mascara = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${emCima ? 0 : 1}"/><stop offset="${emCima / h}" stop-color="#fff"/><stop offset="${1 - embaixo / h}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="${embaixo ? 0 : 1}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );
  const dissolvida = await sharp(foto).ensureAlpha().composite([{ input: mascara, blend: "dest-in" }]).png().toBuffer();
  // No story sobra muito fundo. Em vez de cor chapada, a própria foto muito borrada e escura: dá profundidade sem competir.
  const tela = sharp({ create: { width: largura, height: altura, channels: 3, background: fundo } });
  const ambiente = altura > largura ? await sharp(reta.data).resize(largura, altura, { fit: "cover" }).blur(70).ensureAlpha(0.2).png().toBuffer() : null;
  const saida = await tela
    .composite([...(ambiente ? [{ input: ambiente }] : []), { input: dissolvida, left: 0, top: y }])
    .jpeg({ quality: 92 })
    .toBuffer();
  return `data:image/jpeg;base64,${saida.toString("base64")}`;
}
