import { describe, expect, it } from "vitest";
import { atendeFiltroSituacao, situacaoDoSaldo } from "./situacao.js";

describe("RN07 situação", () => {
  it("saldo 0 é zerado, mesmo sem mínimo", () => {
    expect(situacaoDoSaldo(0, 0)).toBe("zerado");
    expect(situacaoDoSaldo(0, 5)).toBe("zerado");
  });
  it("saldo ≤ mínimo (mínimo > 0) é crítico", () => {
    expect(situacaoDoSaldo(2, 2)).toBe("critico");
    expect(situacaoDoSaldo(1, 3)).toBe("critico");
  });
  it("saldo acima do mínimo é ok", () => {
    expect(situacaoDoSaldo(3, 2)).toBe("ok");
  });
  it("sem mínimo definido (0), qualquer saldo positivo é ok", () => {
    expect(situacaoDoSaldo(1, 0)).toBe("ok");
  });
  it("filtro 'alerta' junta crítico e zerado", () => {
    expect(atendeFiltroSituacao("critico", "alerta")).toBe(true);
    expect(atendeFiltroSituacao("zerado", "alerta")).toBe(true);
    expect(atendeFiltroSituacao("ok", "alerta")).toBe(false);
    expect(atendeFiltroSituacao("ok", "ok")).toBe(true);
  });
});
