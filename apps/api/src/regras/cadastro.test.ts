import { describe, expect, it } from "vitest";
import { ajustarPorCategoria, esquemaEdicaoItem, esquemaNovoItem, formatarCodigo, nomesParecidos } from "./cadastro.js";

describe("código ALM (RN04)", () => {
  it("ALM + 6 dígitos a partir do número", () => {
    expect(formatarCodigo(1)).toBe("ALM000001");
    expect(formatarCodigo(32)).toBe("ALM000032");
    expect(formatarCodigo(999999)).toBe("ALM999999");
  });
  it("recusa números fora da faixa", () => {
    expect(() => formatarCodigo(0)).toThrow();
    expect(() => formatarCodigo(1_000_000)).toThrow();
    expect(() => formatarCodigo(1.5)).toThrow();
  });
});

describe("validação do cadastro", () => {
  it("limpa espaços, mantém a grafia digitada e aplica mínimo 0", () => {
    const r = esquemaNovoItem.parse({ nome: "  Sensor   diferencial ", categoria: "EST", local: "  ", descricao: "" });
    expect(r).toEqual({ nome: "Sensor diferencial", categoria: "EST", local: null, descricao: null, estoqueMinimo: 0 });
  });

  it("mensagens por campo em português", () => {
    const r = esquemaNovoItem.safeParse({ nome: "x", categoria: "OUTRA", estoqueMinimo: -1 });
    const msgs = Object.fromEntries(r.error!.issues.map((i) => [i.path[0], i.message]));
    expect(msgs.nome).toMatch(/nome do item/);
    expect(msgs.categoria).toMatch(/Estoque \(EST\) ou MNT/);
    expect(msgs.estoqueMinimo).toMatch(/negativo/);
  });

  it("não aceita campos que o cliente não pode definir (código, número)", () => {
    expect(esquemaNovoItem.safeParse({ nome: "Novo", categoria: "EST", codigo: "ALM000001" }).success).toBe(false);
    expect(esquemaEdicaoItem.safeParse({ numero: 5 }).success).toBe(false);
    expect(esquemaEdicaoItem.safeParse({}).success).toBe(false);
  });

  it("MNT não tem mínimo nem local; EST não tem etiqueta MNT", () => {
    expect(ajustarPorCategoria({ estoqueMinimo: 3, local: "A1", etiquetaMnt: "123" }, "MNT")).toEqual({
      estoqueMinimo: 0, local: null, etiquetaMnt: "123",
    });
    expect(ajustarPorCategoria({ estoqueMinimo: 3, etiquetaMnt: "123" }, "EST")).toEqual({ estoqueMinimo: 3, etiquetaMnt: null });
  });
});

describe("nomes parecidos (RN09)", () => {
  it("avisa nos casos reais do almoxarifado", () => {
    expect(nomesParecidos("PEPERL FUCHS", "PEPPERL FUCHS")).toBe(true);
    expect(nomesParecidos("FONTE 13.8V PAINEL AC", "FONTE DE ALIMENTAÇÃO 13.8V PAINEL AC")).toBe(true);
    expect(nomesParecidos("SENSOR PRESSAO 0-10", "SENSOR DE PRESSAO 0-10BAR")).toBe(true);
    expect(nomesParecidos("sensor de pressão 0-10bar", "SENSOR DE PRESSAO 0-10BAR TDL")).toBe(true);
  });

  it("não avisa para nomes sem relação", () => {
    expect(nomesParecidos("ANTENA OMNI DIRECIONAL", "BORNE FUSÍVEL")).toBe(false);
    expect(nomesParecidos("TAMPA TDL", "MANIFOLD TDL")).toBe(false);
    expect(nomesParecidos("GEL BOX", "RELÉ VAC 220 VOLTS")).toBe(false);
  });
});
