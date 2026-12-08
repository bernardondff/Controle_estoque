import { describe, expect, it } from "vitest";
import { descricaoDoEstorno, esquemaEstorno, impedimentoDoEstorno, saldoAposEstorno, type Original } from "./estorno.js";

const mov = (tipo: Original["tipo"], saldoAnterior: number, saldoPosterior: number): Original => ({
  tipo, saldoAnterior, saldoPosterior, dataHora: new Date("2026-12-07T18:52:00Z"),
});

describe("estorno", () => {
  it("desfaz a variação do original sobre o saldo de agora", () => {
    expect(saldoAposEstorno(mov("SAIDA", 5, 3), 3)).toBe(5);
    expect(saldoAposEstorno(mov("SAIDA", 5, 3), 1)).toBe(3); // houve outra saída depois
    expect(saldoAposEstorno(mov("ENTRADA", 1, 5), 5)).toBe(1);
    expect(saldoAposEstorno(mov("INVENTARIO", 8, 7), 7)).toBe(8);
    expect(saldoAposEstorno(mov("INVENTARIO", 2, 6), 6)).toBe(2);
  });

  it("RN01: recusa quando o saldo ficaria negativo", () => {
    expect(saldoAposEstorno(mov("ENTRADA", 0, 4), 3)).toBeNull();
    expect(saldoAposEstorno(mov("ENTRADA", 0, 4), 4)).toBe(0);
  });

  it("não estorna estorno, nem duas vezes, nem inventário sem diferença", () => {
    expect(impedimentoDoEstorno(mov("ESTORNO", 3, 4), false)).toBe("e-estorno");
    expect(impedimentoDoEstorno(mov("SAIDA", 4, 3), true)).toBe("ja-estornado");
    expect(impedimentoDoEstorno(mov("INVENTARIO", 7, 7), false)).toBe("sem-diferenca");
    expect(impedimentoDoEstorno(mov("SAIDA", 4, 3), false)).toBeNull();
  });

  it("descreve o original no fuso de São Paulo", () => {
    expect(descricaoDoEstorno(mov("SAIDA", 4, 3))).toBe("Estorno da saída de 07/12/2026 15:52");
    expect(descricaoDoEstorno(mov("INVENTARIO", 8, 7))).toBe("Estorno do inventário de 07/12/2026 15:52");
  });

  it("exige motivo", () => {
    expect(esquemaEstorno.safeParse({}).success).toBe(false);
    expect(esquemaEstorno.safeParse({ motivo: "  " }).success).toBe(false);
    expect(esquemaEstorno.parse({ motivo: "  Lançado no item errado " })).toEqual({ motivo: "Lançado no item errado" });
  });
});
