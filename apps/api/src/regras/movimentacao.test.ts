import { describe, expect, it } from "vitest";
import { esquemaNovaMovimentacao, saldoPosterior } from "./movimentacao.js";

describe("saldoPosterior", () => {
  it("entrada soma", () => expect(saldoPosterior("ENTRADA", 3, 2)).toBe(5));
  it("saída subtrai", () => expect(saldoPosterior("SAIDA", 2, 5)).toBe(3));
  it("RN01: saída pode zerar o saldo", () => expect(saldoPosterior("SAIDA", 5, 5)).toBe(0));
  it("RN01: saída maior que o saldo é bloqueada", () => expect(saldoPosterior("SAIDA", 6, 5)).toBeNull());
  it("RN06: inventário substitui o saldo, para mais ou para menos", () => {
    expect(saldoPosterior("INVENTARIO", 7, 2)).toBe(7);
    expect(saldoPosterior("INVENTARIO", 0, 4)).toBe(0);
  });
});

const saidaValida = { item: "alm000023", tipo: "SAIDA", quantidade: 1, estacao: "ERP-123", os: "OS-1", motivo: "Manutenção corretiva" };

function campos(dados: unknown) {
  const r = esquemaNovaMovimentacao.safeParse(dados);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("esquemaNovaMovimentacao", () => {
  it("aceita uma saída completa e normaliza o código", () => {
    const r = esquemaNovaMovimentacao.parse(saidaValida);
    expect(r.item).toBe("ALM000023");
  });
  it("RN02: saída exige estação e OS", () => {
    expect(Object.keys(campos({ ...saidaValida, estacao: " ", os: undefined }))).toEqual(["estacao", "os"]);
  });
  it("RN10: quantidade inteira e maior que zero", () => {
    expect(campos({ ...saidaValida, quantidade: 0 })).toHaveProperty("quantidade");
    expect(campos({ ...saidaValida, quantidade: 1.5 })).toHaveProperty("quantidade");
    expect(campos({ ...saidaValida, quantidade: "2" })).toHaveProperty("quantidade");
  });
  it("RN10: inventário aceita zero e recebe o motivo fixo", () => {
    const r = esquemaNovaMovimentacao.parse({ item: "ALM000001", tipo: "INVENTARIO", quantidade: 0 });
    expect(r.motivo).toBe("Inventário");
  });
  it("motivo precisa ser da lista do tipo", () => {
    expect(campos({ ...saidaValida, motivo: "Compra / recebimento" })).toHaveProperty("motivo");
    expect(campos({ item: "ALM000001", tipo: "ENTRADA", quantidade: 1 })).toHaveProperty("motivo");
  });
  it("entrada não exige origem nem NF", () => {
    expect(campos({ item: "ALM000001", tipo: "ENTRADA", quantidade: 1, motivo: "Compra / recebimento" })).toEqual({});
  });
  it("ESTORNO não entra por esta rota", () => {
    expect(campos({ ...saidaValida, tipo: "ESTORNO" })).toHaveProperty("tipo");
  });
});
