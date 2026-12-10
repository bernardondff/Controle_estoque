import { describe, expect, it } from "vitest";
import { cabeNaAprovacao, calcularSaldos, disponivel, saldoPosterior, somaSaldos, type Efeito } from "./saldo.js";

const ef = (tipo: Efeito["tipo"], quantidade: number, almoxarifadoId = "central", extra: Partial<Efeito> = {}): Efeito => ({
  tipo, quantidade, almoxarifadoId, almoxarifadoDestinoId: null, saldoAnterior: 0, saldoPosterior: 0, ...extra,
});

describe("cálculo do saldo por almoxarifado", () => {
  it("entrada soma, saída subtrai, por almoxarifado", () => {
    const s = calcularSaldos([ef("ENTRADA", 5), ef("ENTRADA", 2, "base-sul"), ef("SAIDA", 3)]);
    expect(s.get("central")).toBe(2);
    expect(s.get("base-sul")).toBe(2);
    expect(somaSaldos(s)).toBe(4);
  });

  it("RN16: inventário substitui só o saldo daquele almoxarifado", () => {
    const s = calcularSaldos([ef("ENTRADA", 5), ef("ENTRADA", 4, "base-sul"), ef("INVENTARIO", 1, "base-sul")]);
    expect(s.get("central")).toBe(5);
    expect(s.get("base-sul")).toBe(1);
  });

  it("RN15: transferência tira da origem e põe no destino; o total não muda", () => {
    const s = calcularSaldos([ef("ENTRADA", 10), ef("TRANSFERENCIA", 3, "central", { almoxarifadoDestinoId: "veiculo" })]);
    expect(s.get("central")).toBe(7);
    expect(s.get("veiculo")).toBe(3);
    expect(somaSaldos(s)).toBe(10);
  });

  it("estorno aplica a variação gravada na origem e devolve do destino na transferência", () => {
    const s = calcularSaldos([
      ef("ENTRADA", 10),
      ef("TRANSFERENCIA", 3, "central", { almoxarifadoDestinoId: "veiculo" }),
      ef("ESTORNO", 3, "central", { almoxarifadoDestinoId: "veiculo", saldoAnterior: 7, saldoPosterior: 10 }),
      ef("SAIDA", 2),
      ef("ESTORNO", 2, "central", { saldoAnterior: 8, saldoPosterior: 10 }),
    ]);
    expect(s.get("central")).toBe(10);
    expect(s.get("veiculo")).toBe(0);
  });
});

describe("nova movimentação sobre o disponível (RN01 + RN12)", () => {
  it("saída e transferência não passam do disponível (saldo − reservado)", () => {
    const e = { saldo: 5, reservado: 3 };
    expect(disponivel(e)).toBe(2);
    expect(saldoPosterior("SAIDA", 2, e)).toBe(3);
    expect(saldoPosterior("SAIDA", 3, e)).toBeNull();
    expect(saldoPosterior("TRANSFERENCIA", 3, e)).toBeNull();
  });
  it("pedido que reserva todo o disponível barra a segunda saída", () => {
    expect(saldoPosterior("SAIDA", 1, { saldo: 4, reservado: 4 })).toBeNull();
  });
  it("entrada soma e inventário substitui, mesmo com reserva", () => {
    expect(saldoPosterior("ENTRADA", 2, { saldo: 1, reservado: 1 })).toBe(3);
    expect(saldoPosterior("INVENTARIO", 0, { saldo: 6, reservado: 2 })).toBe(0);
  });
});

describe("RN14: aprovação confere o disponível somando a reserva do próprio pedido", () => {
  it("aprova quando só este pedido reserva o saldo", () => {
    expect(cabeNaAprovacao(4, { saldo: 4, reservado: 4 })).toBe(true);
  });
  it("recusa quando o saldo caiu depois do pedido", () => {
    expect(cabeNaAprovacao(4, { saldo: 3, reservado: 4 })).toBe(false);
  });
  it("recusa quando outros pedidos reservam parte do saldo", () => {
    expect(cabeNaAprovacao(3, { saldo: 4, reservado: 5 })).toBe(false);
    expect(cabeNaAprovacao(3, { saldo: 5, reservado: 5 })).toBe(true);
  });
});
