import { describe, expect, it } from "vitest";
import { distribuir, esquemaPedidoEtiquetas, posicaoNaFolha } from "./etiquetas.js";

describe("etiquetas", () => {
  it("lê códigos com cópias, soma repetidos e aceita minúsculas", () => {
    const r = esquemaPedidoEtiquetas.parse({ codigos: "ALM000020:2, alm000023 ,ALM000020", inicio: "3" });
    expect(r).toEqual({ codigos: [{ codigo: "ALM000020", copias: 3 }, { codigo: "ALM000023", copias: 1 }], inicio: 3 });
  });

  it("recusa código inválido, cópias fora da faixa, posição inicial fora da folha e pedido vazio", () => {
    expect(esquemaPedidoEtiquetas.safeParse({ codigos: "XYZ" }).success).toBe(false);
    expect(esquemaPedidoEtiquetas.safeParse({ codigos: "ALM000001:0" }).success).toBe(false);
    expect(esquemaPedidoEtiquetas.safeParse({ codigos: "ALM000001:100" }).success).toBe(false);
    expect(esquemaPedidoEtiquetas.safeParse({ codigos: "ALM000001", inicio: "15" }).success).toBe(false);
    expect(esquemaPedidoEtiquetas.safeParse({ codigos: " , " }).success).toBe(false);
    expect(esquemaPedidoEtiquetas.safeParse({}).success).toBe(false);
  });

  it("posições da folha: 2 colunas × 7 linhas", () => {
    expect(posicaoNaFolha(1)).toEqual({ x: 4.65, y: 15.15 });
    expect(posicaoNaFolha(2).x).toBeCloseTo(106.25);
    expect(posicaoNaFolha(14).y).toBeCloseTo(15.15 + 6 * 38.1);
    // a última etiqueta cabe na folha A4
    expect(posicaoNaFolha(14).y + 38.1).toBeLessThan(297);
    expect(posicaoNaFolha(14).x + 99.1).toBeLessThan(210);
  });

  it("começa na posição escolhida e passa para a folha seguinte", () => {
    const folhas = distribuir([{ codigo: "A", copias: 2 }, { codigo: "B", copias: 12 }], 3);
    expect(folhas).toHaveLength(2);
    expect(folhas[0][0]).toEqual({ posicao: 3, codigo: "A" });
    expect(folhas[0]).toHaveLength(12);
    expect(folhas[1]).toEqual([{ posicao: 1, codigo: "B" }, { posicao: 2, codigo: "B" }]);
  });
});
