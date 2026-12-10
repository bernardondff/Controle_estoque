import { describe, expect, it } from "vitest";
import { esquemaNovaMovimentacao, ficaPendente } from "./movimentacao.js";

const saidaValida = {
  item: "alm000023", tipo: "SAIDA", quantidade: 1, almoxarifado: "central",
  estacao: "ERP-123", os: "OS-1", motivo: "Manutenção corretiva",
};

function campos(dados: unknown) {
  const r = esquemaNovaMovimentacao.safeParse(dados);
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("esquemaNovaMovimentacao", () => {
  it("aceita uma saída completa e normaliza o código", () => {
    const r = esquemaNovaMovimentacao.parse(saidaValida);
    expect(r.item).toBe("ALM000023");
    expect(r.almoxarifado).toBe("central");
  });
  it("exige o almoxarifado", () => {
    expect(campos({ ...saidaValida, almoxarifado: undefined })).toHaveProperty("almoxarifado");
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
    const r = esquemaNovaMovimentacao.parse({ item: "ALM000001", tipo: "INVENTARIO", quantidade: 0, almoxarifado: "central" });
    expect(r.motivo).toBe("Inventário");
  });
  it("motivo precisa ser da lista do tipo", () => {
    expect(campos({ ...saidaValida, motivo: "Compra / recebimento" })).toHaveProperty("motivo");
    expect(campos({ item: "ALM000001", tipo: "ENTRADA", quantidade: 1, almoxarifado: "central" })).toHaveProperty("motivo");
  });
  it("entrada não exige origem nem NF", () => {
    expect(campos({ item: "ALM000001", tipo: "ENTRADA", quantidade: 1, almoxarifado: "central", motivo: "Compra / recebimento" })).toEqual({});
  });
  it("ESTORNO não entra por esta rota", () => {
    expect(campos({ ...saidaValida, tipo: "ESTORNO" })).toHaveProperty("tipo");
  });

  const transf = { item: "ALM000001", tipo: "TRANSFERENCIA", quantidade: 3, almoxarifado: "central", destino: "veiculo-norte", motivo: "Abastecer veículo / equipe" };

  it("transferência: destino obrigatório, motivo da lista própria, sem estação nem OS", () => {
    const r = esquemaNovaMovimentacao.parse({ ...transf, estacao: "ERP-1", os: "OS-9" });
    expect(r).toMatchObject({ destino: "veiculo-norte", estacao: undefined, os: undefined });
    expect(campos({ ...transf, destino: undefined })).toHaveProperty("destino");
    expect(campos({ ...transf, motivo: "Manutenção corretiva" })).toHaveProperty("motivo");
  });
  it("RN15: origem e destino iguais → erro no campo destino", () => {
    expect(campos({ ...transf, destino: "Central" })).toEqual({ destino: "O destino precisa ser diferente da origem." });
  });
});

describe("RN11: quando o pedido fica pendente", () => {
  it("saída e transferência de item que exige aprovação, por quem não é Administrador", () => {
    expect(ficaPendente("SAIDA", true, "OPERADOR")).toBe(true);
    expect(ficaPendente("TRANSFERENCIA", true, "OPERADOR")).toBe(true);
    expect(ficaPendente("SAIDA", false, "OPERADOR")).toBe(false);
    expect(ficaPendente("ENTRADA", true, "OPERADOR")).toBe(false);
  });
  it("inventário de quem não é Administrador, com ou sem a marca no item", () => {
    expect(ficaPendente("INVENTARIO", false, "OPERADOR")).toBe(true);
  });
  it("movimentação do Administrador nunca fica pendente", () => {
    expect(ficaPendente("SAIDA", true, "ADMIN")).toBe(false);
    expect(ficaPendente("INVENTARIO", false, "ADMIN")).toBe(false);
  });
});
