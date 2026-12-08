import { z } from "zod";

/*
 * Etiquetas (CLAUDE.md §6): A4 com 2 × 7 etiquetas de 99,1 × 38,1 mm (folha padrão de 14 por
 * folha). As medidas da folha ficam aqui, num lugar só: se a marca comprada tiver margens
 * diferentes, basta ajustar FOLHA.
 */

export const FOLHA = {
  largura: 210,
  altura: 297,
  colunas: 2,
  linhas: 7,
  etiqueta: { largura: 99.1, altura: 38.1 },
  margemSuperior: 15.15,
  margemEsquerda: 4.65,
  passoHorizontal: 101.6, // largura + 2,5 mm entre as colunas
  passoVertical: 38.1, // sem espaço entre as linhas
} as const;

export const POR_FOLHA = FOLHA.colunas * FOLHA.linhas;
export const COPIAS_MAXIMO = 99;
export const ETIQUETAS_MAXIMO = POR_FOLHA * 30;

/** Canto superior esquerdo (mm) da posição 1..14, contada da esquerda para a direita, de cima para baixo. */
export function posicaoNaFolha(posicao: number): { x: number; y: number } {
  const i = posicao - 1;
  return {
    x: FOLHA.margemEsquerda + (i % FOLHA.colunas) * FOLHA.passoHorizontal,
    y: FOLHA.margemSuperior + Math.floor(i / FOLHA.colunas) * FOLHA.passoVertical,
  };
}

export interface Pedido {
  codigo: string;
  copias: number;
}

/**
 * `codigos=ALM000020:2,ALM000023,ALM000031:1` — código e, opcionalmente, quantas cópias (padrão 1).
 * Código repetido soma as cópias e mantém a primeira posição.
 */
const esquemaCodigos = z
  .string({ error: "Informe os itens (codigos=ALM000001:2,ALM000002)." })
  .trim()
  .min(1, { error: "Escolha pelo menos um item." })
  .max(4000, { error: "Itens demais num pedido só." })
  .transform((texto, ctx) => {
    const pedidos = new Map<string, number>();
    for (const parte of texto.split(",").map((p) => p.trim()).filter(Boolean)) {
      const m = /^(ALM\d{6})(?::(\d{1,3}))?$/i.exec(parte);
      if (!m) {
        ctx.addIssue({ code: "custom", message: `"${parte}" não é um código ALM válido.` });
        return z.NEVER;
      }
      const copias = m[2] === undefined ? 1 : Number(m[2]);
      if (copias < 1 || copias > COPIAS_MAXIMO) {
        ctx.addIssue({ code: "custom", message: `Cópias de ${m[1].toUpperCase()}: de 1 a ${COPIAS_MAXIMO}.` });
        return z.NEVER;
      }
      const codigo = m[1].toUpperCase();
      pedidos.set(codigo, (pedidos.get(codigo) ?? 0) + copias);
    }
    const lista: Pedido[] = [...pedidos].map(([codigo, copias]) => ({ codigo, copias }));
    if (lista.length === 0) {
      ctx.addIssue({ code: "custom", message: "Escolha pelo menos um item." });
      return z.NEVER;
    }
    if (lista.reduce((s, p) => s + p.copias, 0) > ETIQUETAS_MAXIMO) {
      ctx.addIssue({ code: "custom", message: `No máximo ${ETIQUETAS_MAXIMO} etiquetas por vez.` });
      return z.NEVER;
    }
    return lista;
  });

export const esquemaPedidoEtiquetas = z.object({
  codigos: esquemaCodigos,
  inicio: z.coerce
    .number({ error: "Posição inicial inválida." })
    .int({ error: "Posição inicial inválida." })
    .min(1, { error: `A posição inicial vai de 1 a ${POR_FOLHA}.` })
    .max(POR_FOLHA, { error: `A posição inicial vai de 1 a ${POR_FOLHA}.` })
    .default(1),
});

/**
 * Distribui as cópias nas folhas: as posições antes de `inicio` (folha já usada) ficam em branco
 * na primeira folha. Devolve, por folha, a lista de [posição, código].
 */
export function distribuir(pedidos: Pedido[], inicio: number): { posicao: number; codigo: string }[][] {
  const folhas: { posicao: number; codigo: string }[][] = [];
  let indice = inicio - 1; // índice global de etiqueta, contando as puladas
  for (const p of pedidos) {
    for (let c = 0; c < p.copias; c++, indice++) {
      const folha = Math.floor(indice / POR_FOLHA);
      (folhas[folha] ??= []).push({ posicao: (indice % POR_FOLHA) + 1, codigo: p.codigo });
    }
  }
  return folhas;
}
