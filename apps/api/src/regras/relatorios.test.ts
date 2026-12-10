import { describe, expect, it } from "vitest";
import { slugDoNome } from "./almoxarifados.js";
import { esquemaRejeicao, situacaoDoPedido, vale } from "./aprovacao.js";
import { mesDe, movimentoMensal, quantidadeParaComprar, ranking, rotuloMes, ultimosMeses } from "./relatorios.js";

describe("RN18: sugestão de compra", () => {
  it("quantidade para chegar ao máximo (critério: máx 10, saldo 4 → 6)", () => {
    expect(quantidadeParaComprar(4, 10)).toBe(6);
  });
  it("nunca negativa; sem máximo definido → null", () => {
    expect(quantidadeParaComprar(12, 10)).toBe(0);
    expect(quantidadeParaComprar(1, 0)).toBeNull();
  });
});

describe("meses no fuso de São Paulo", () => {
  it("o mês vem do horário local (01/01 00:30 UTC ainda é dezembro em SP)", () => {
    expect(mesDe(new Date("2027-01-01T00:30:00Z"))).toBe("2026-12");
  });
  it("últimos meses atravessam a virada do ano", () => {
    expect(ultimosMeses(3, new Date("2027-01-15T12:00:00Z"))).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(rotuloMes("2026-12")).toBe("dez/2026");
  });
  it("entradas × saídas por mês, com zero nos meses sem movimento", () => {
    const agora = new Date("2026-12-10T12:00:00Z");
    const r = movimentoMensal(
      [
        { tipo: "ENTRADA", quantidade: 5, dataHora: new Date("2026-12-02T12:00:00Z") },
        { tipo: "SAIDA", quantidade: 2, dataHora: new Date("2026-12-03T12:00:00Z") },
        { tipo: "SAIDA", quantidade: 1, dataHora: new Date("2026-10-03T12:00:00Z") },
        { tipo: "SAIDA", quantidade: 9, dataHora: new Date("2025-01-03T12:00:00Z") }, // fora da janela
      ],
      3,
      agora,
    );
    expect(r).toEqual([
      { mes: "2026-10", rotulo: "out/2026", entradas: 0, saidas: 1 },
      { mes: "2026-11", rotulo: "nov/2026", entradas: 0, saidas: 0 },
      { mes: "2026-12", rotulo: "dez/2026", entradas: 5, saidas: 2 },
    ]);
  });
});

describe("ranking de consumo", () => {
  it("soma por chave, ordena do maior para o menor e corta no limite", () => {
    const r = ranking(
      [{ chave: "B", quantidade: 2 }, { chave: "A", quantidade: 1 }, { chave: "B", quantidade: 3 }, { chave: "C", quantidade: 4 }, { chave: "A", quantidade: 3 }],
      2,
    );
    expect(r).toEqual([{ chave: "B", quantidade: 5 }, { chave: "A", quantidade: 4 }]);
  });
});

describe("aprovação", () => {
  it("situação do pedido", () => {
    expect(situacaoDoPedido(false, null)).toBeNull();
    expect(situacaoDoPedido(true, null)).toBe("pendente");
    expect(situacaoDoPedido(true, { aprovada: true })).toBe("aprovada");
    expect(situacaoDoPedido(true, { aprovada: false })).toBe("rejeitada");
  });
  it("RN13: só vale o que não é pendente ou foi aprovado", () => {
    expect(vale(false, null)).toBe(true);
    expect(vale(true, null)).toBe(false);
    expect(vale(true, { aprovada: false })).toBe(false);
    expect(vale(true, { aprovada: true })).toBe(true);
  });
  it("rejeição exige motivo", () => {
    expect(esquemaRejeicao.safeParse({}).success).toBe(false);
    expect(esquemaRejeicao.safeParse({ motivo: " " }).success).toBe(false);
    expect(esquemaRejeicao.parse({ motivo: " Sem OS aberta " })).toEqual({ motivo: "Sem OS aberta" });
  });
});

describe("almoxarifados", () => {
  it("id é o slug do nome, sem acentos", () => {
    expect(slugDoNome("Veículo — Equipe Norte")).toBe("veiculo-equipe-norte");
    expect(slugDoNome("  Base Regional de Joinville ")).toBe("base-regional-de-joinville");
  });
});
