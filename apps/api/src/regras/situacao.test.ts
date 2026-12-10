import { describe, expect, it } from "vitest";
import { alertaDa, atendeFiltroSituacao, situacaoDoSaldo } from "./situacao.js";

const niveis = (estoqueMinimo = 0, pontoReposicao = 0, estoqueMaximo = 0) => ({ estoqueMinimo, pontoReposicao, estoqueMaximo });

describe("RN07 situação (com reposição e máximo)", () => {
  it("saldo 0 é zerado, mesmo sem níveis", () => {
    expect(situacaoDoSaldo(0, niveis())).toBe("zerado");
    expect(situacaoDoSaldo(0, niveis(5, 8, 10))).toBe("zerado");
  });
  it("saldo ≤ mínimo (mínimo > 0) é crítico", () => {
    expect(situacaoDoSaldo(2, niveis(2))).toBe("critico");
    expect(situacaoDoSaldo(1, niveis(3, 5))).toBe("critico");
  });
  it("saldo ≤ ponto de reposição é repor (critério: mín 2, repor 5, máx 10, saldo 4)", () => {
    expect(situacaoDoSaldo(4, niveis(2, 5, 10))).toBe("repor");
    expect(situacaoDoSaldo(5, niveis(2, 5, 10))).toBe("repor");
    expect(situacaoDoSaldo(3, niveis(0, 5))).toBe("repor");
  });
  it("saldo acima do máximo é excesso", () => {
    expect(situacaoDoSaldo(11, niveis(2, 5, 10))).toBe("excesso");
    expect(situacaoDoSaldo(10, niveis(2, 5, 10))).toBe("ok");
  });
  it("sem níveis definidos, qualquer saldo positivo é ok", () => {
    expect(situacaoDoSaldo(1, niveis())).toBe("ok");
    expect(situacaoDoSaldo(500, niveis(2, 5))).toBe("ok");
  });
  it("a ordem vale: crítico vence repor quando os dois se aplicam", () => {
    expect(situacaoDoSaldo(2, niveis(2, 5))).toBe("critico");
  });
  it("filtros: alerta = crítico ou zerado; atencao = + repor", () => {
    expect(atendeFiltroSituacao("critico", "alerta")).toBe(true);
    expect(atendeFiltroSituacao("zerado", "alerta")).toBe(true);
    expect(atendeFiltroSituacao("repor", "alerta")).toBe(false);
    expect(atendeFiltroSituacao("repor", "atencao")).toBe(true);
    expect(atendeFiltroSituacao("excesso", "atencao")).toBe(false);
    expect(atendeFiltroSituacao("ok", "ok")).toBe(true);
  });
  it("aviso depois da movimentação: zerado, crítico e repor; ok e excesso não", () => {
    expect(alertaDa("repor")).toBe("repor");
    expect(alertaDa("excesso")).toBeUndefined();
    expect(alertaDa("ok")).toBeUndefined();
  });
});
