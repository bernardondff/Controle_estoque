import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PASTA_UPLOADS } from "../config.js";

/*
 * Fotos de itens (CLAUDE.md §10): ~1200 px e < 300 KB, em JPEG.
 * Corrige a rotação das fotos do celular/tablet (EXIF) e descarta os metadados (GPS etc.).
 */

export const LADO_MAXIMO = 1200;
export const TAMANHO_ALVO = 300 * 1024;
export const ENVIO_MAXIMO = 15 * 1024 * 1024; // foto original do tablet/celular

export class ImagemInvalida extends Error {}

export async function prepararFoto(original: Buffer): Promise<Buffer> {
  let lado = LADO_MAXIMO;
  try {
    for (;;) {
      for (const qualidade of [82, 74, 66, 58, 50]) {
        const saida = await sharp(original, { failOn: "error", limitInputPixels: 80_000_000 })
          .rotate()
          .resize({ width: lado, height: lado, fit: "inside", withoutEnlargement: true })
          .flatten({ background: "#ffffff" })
          .jpeg({ quality: qualidade, mozjpeg: true })
          .toBuffer();
        if (saida.length < TAMANHO_ALVO || (lado <= 600 && qualidade === 50)) return saida;
      }
      lado = Math.round(lado * 0.8);
    }
  } catch (e) {
    throw new ImagemInvalida(e instanceof Error ? e.message : String(e));
  }
}

/** Grava a foto pronta em uploads/itens e devolve o caminho relativo guardado no banco. */
export async function gravarFoto(codigo: string, jpeg: Buffer): Promise<string> {
  const nome = `${codigo}-${Date.now().toString(36)}${randomBytes(3).toString("hex")}.jpg`;
  const pasta = path.join(PASTA_UPLOADS, "itens");
  await fs.mkdir(pasta, { recursive: true });
  await fs.writeFile(path.join(pasta, nome), jpeg);
  return `itens/${nome}`;
}

/** Apaga o arquivo de uma foto removida. Se já não existir, tudo bem. */
export async function apagarArquivoFoto(caminho: string): Promise<void> {
  const alvo = path.resolve(PASTA_UPLOADS, caminho);
  if (!alvo.startsWith(path.resolve(PASTA_UPLOADS) + path.sep)) return; // nunca fora da pasta de uploads
  await fs.rm(alvo, { force: true });
}
