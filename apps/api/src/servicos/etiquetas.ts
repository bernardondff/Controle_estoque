import { createRequire } from "node:module";
import PDFDocument from "pdfkit";
import bwipjs from "bwip-js/node";
import { itensParaEtiqueta } from "../repositorios/itens.js";
import { distribuir, FOLHA, posicaoNaFolha, type Pedido } from "../regras/etiquetas.js";

/*
 * PDF das etiquetas (CLAUDE.md §6): QR + Code 128 + nome + código; MNT com a marca "MNT · ORACLE".
 * QR e Code 128 levam só o código ALM — é o que GET /api/leitura reconhece.
 * Os códigos são desenhados em vetor a partir da matriz do bwip-js (módulos do QR e larguras das
 * barras do Code 128), nítidos em qualquer impressora.
 * Fonte: Fira Sans (a mesma da interface), embutida no PDF.
 */

const exigir = createRequire(import.meta.url);
const FONTE = {
  normal: exigir.resolve("@fontsource/fira-sans/files/fira-sans-latin-500-normal.woff"),
  nome: exigir.resolve("@fontsource/fira-sans/files/fira-sans-latin-600-normal.woff"),
  codigo: exigir.resolve("@fontsource/fira-sans/files/fira-sans-latin-700-normal.woff"),
};

const MM = 72 / 25.4; // pontos por milímetro
const MARINHO = "#28285C";

type ItemEtiqueta = Awaited<ReturnType<typeof itensParaEtiqueta>>[number];

export type ResultadoEtiquetas =
  | { tipo: "ok"; pdf: Buffer; etiquetas: number; folhas: number }
  | { tipo: "nao-encontrados"; codigos: string[] };

export async function gerarEtiquetas(pedidos: Pedido[], inicio: number): Promise<ResultadoEtiquetas> {
  const itens = await itensParaEtiqueta(pedidos.map((p) => p.codigo));
  const porCodigo = new Map(itens.map((i) => [i.codigo, i]));
  const faltando = pedidos.map((p) => p.codigo).filter((c) => !porCodigo.has(c));
  if (faltando.length) return { tipo: "nao-encontrados", codigos: faltando };

  const folhas = distribuir(pedidos, inicio);
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    info: { Title: "Etiquetas — Almoxarifado de Telemetria", Author: "SCGÁS · Controle de Estoque" },
  });
  doc.registerFont("normal", FONTE.normal);
  doc.registerFont("nome", FONTE.nome);
  doc.registerFont("codigo", FONTE.codigo);

  const partes: Buffer[] = [];
  doc.on("data", (b: Buffer) => partes.push(b));
  const fim = new Promise<void>((r) => doc.on("end", () => r()));

  const cache = new Map<string, Codigos>();
  for (const folha of folhas) {
    doc.addPage({ size: "A4", margin: 0 });
    for (const { posicao, codigo } of folha) {
      const codigos = cache.get(codigo) ?? codificar(codigo);
      cache.set(codigo, codigos);
      const { x, y } = posicaoNaFolha(posicao);
      desenharEtiqueta(doc, porCodigo.get(codigo)!, codigos, x, y);
    }
  }
  doc.end();
  await fim;
  return {
    tipo: "ok",
    pdf: Buffer.concat(partes),
    etiquetas: folhas.reduce((s, f) => s + f.length, 0),
    folhas: folhas.length,
  };
}

/* Medidas dentro da etiqueta, em mm a partir do canto superior esquerdo (99,1 × 38,1). */
const L = {
  qr: { x: 4, tamanho: 26 },
  texto: { x: 35, largura: 60 },
  nome: { y: 4.2, pontos: 9, linhas: 2 },
  codigo: { y: 12.2, pontos: 15 },
  barras: { y: 19.6, altura: 9.6, modulo: 0.38 },
  rodape: { y: 31.6, pontos: 6.5 },
};

function desenharEtiqueta(doc: PDFKit.PDFDocument, item: ItemEtiqueta, codigos: Codigos, xMm: number, yMm: number) {
  const X = (mm: number) => (xMm + mm) * MM;
  const Y = (mm: number) => (yMm + mm) * MM;
  const alturaEtq = FOLHA.etiqueta.altura;

  // QR Code centralizado na altura, com zona livre de 4 mm à esquerda.
  const qrY = (alturaEtq - L.qr.tamanho) / 2;
  desenharQr(doc, codigos.qr, X(L.qr.x), Y(qrY), L.qr.tamanho * MM);

  // Nome em até 2 linhas (cortado com "…"), em caixa como foi cadastrado.
  doc.font("nome").fontSize(L.nome.pontos).fillColor("#111111");
  doc.text(item.nome, X(L.texto.x), Y(L.nome.y), {
    width: L.texto.largura * MM,
    height: L.nome.pontos * 1.2 * L.nome.linhas,
    lineGap: 0,
    ellipsis: "…",
  });

  // Código ALM em destaque: nunca cortado.
  doc.font("codigo").fontSize(L.codigo.pontos).fillColor("#111111");
  doc.text(item.codigo, X(L.texto.x), Y(L.codigo.y), { width: L.texto.largura * MM, lineBreak: false, characterSpacing: 0.4 });

  // Code 128 com módulo de ~0,38 mm (largura natural; o leitor USB lê com folga).
  const modulos = codigos.barras.reduce((a, b) => a + b, 0);
  const modulo = Math.min(L.barras.modulo, (L.texto.largura - 2) / modulos);
  desenharBarras(doc, codigos.barras, X(L.texto.x + 1), Y(L.barras.y), modulo * MM, L.barras.altura * MM);

  // Rodapé: origem à esquerda; nos MNT, a marca "MNT · ORACLE" à direita.
  doc.font("normal").fontSize(L.rodape.pontos).fillColor("#333333");
  const textoRodape = item.categoria === "MNT" && item.etiquetaMnt ? `Etiqueta MNT ${item.etiquetaMnt}` : "SCGÁS · Telemetria";
  doc.text(textoRodape, X(L.texto.x), Y(L.rodape.y + 0.5), { width: 34 * MM, lineBreak: false, ellipsis: "…" });
  if (item.categoria === "MNT") {
    const rotulo = "MNT · ORACLE";
    doc.font("codigo").fontSize(L.rodape.pontos);
    const largura = doc.widthOfString(rotulo, { characterSpacing: 0.3 }) + 2.4 * MM;
    const altura = 3.6 * MM;
    const direita = X(L.texto.x + L.texto.largura);
    doc.roundedRect(direita - largura, Y(L.rodape.y), largura, altura, 0.7 * MM).fill(MARINHO);
    doc.fillColor("#FFFFFF").text(rotulo, direita - largura, Y(L.rodape.y) + (altura - L.rodape.pontos) / 2 + 0.3, {
      width: largura,
      align: "center",
      lineBreak: false,
      characterSpacing: 0.3,
    });
  }
  doc.fillColor("#000000");
}

interface Codigos {
  qr: { lado: number; modulos: number[] }; // matriz lado × lado, 1 = módulo escuro
  barras: number[]; // larguras alternadas barra, espaço, barra… em módulos
}

function codificar(codigo: string): Codigos {
  const [qr] = bwipjs.raw({ bcid: "qrcode", text: codigo, eclevel: "M" } as Parameters<typeof bwipjs.raw>[0]);
  const [c128] = bwipjs.raw({ bcid: "code128", text: codigo });
  if (!("pixs" in qr) || !("sbs" in c128)) throw new Error("Saída inesperada do bwip-js");
  return { qr: { lado: qr.pixx, modulos: qr.pixs }, barras: c128.sbs };
}

/** QR: um retângulo por sequência de módulos escuros na linha, tudo num preenchimento só. */
function desenharQr(doc: PDFKit.PDFDocument, qr: Codigos["qr"], x: number, y: number, tamanho: number) {
  const m = tamanho / qr.lado;
  for (let lin = 0; lin < qr.lado; lin++) {
    for (let col = 0; col < qr.lado; ) {
      if (!qr.modulos[lin * qr.lado + col]) { col++; continue; }
      const inicio = col;
      while (col < qr.lado && qr.modulos[lin * qr.lado + col]) col++;
      // 0,02 pt a mais para não aparecer fresta entre linhas vizinhas em leitores de PDF com suavização
      doc.rect(x + inicio * m, y + lin * m, (col - inicio) * m, m + 0.02);
    }
  }
  doc.fill("#000000");
}

/** Code 128: as larguras vêm alternadas (barra, espaço, barra…), começando por barra. */
function desenharBarras(doc: PDFKit.PDFDocument, larguras: number[], x: number, y: number, modulo: number, altura: number) {
  let pos = x;
  larguras.forEach((w, i) => {
    if (i % 2 === 0) doc.rect(pos, y, w * modulo, altura);
    pos += w * modulo;
  });
  doc.fill("#000000");
}
