import { describe, expect, it } from "vitest";
import { correspondeBusca } from "./busca.js";

describe("busca", () => {
  it("ignora acento e caixa", () => {
    expect(correspondeBusca("pressao", ["SENSOR DE PRESSÃO 0-35BAR"])).toBe(true);
  });
  it("exige todas as palavras", () => {
    expect(correspondeBusca("sensor tdl", ["SENSOR DE PRESSAO 0-10BAR TDL"])).toBe(true);
    expect(correspondeBusca("sensor tdl", ["SENSOR DE PRESSAO 0-10BAR"])).toBe(false);
  });
  it("RN09: nomes parecidos não se confundem", () => {
    expect(correspondeBusca("pepperl", ["PEPERL FUCHS"])).toBe(false);
    expect(correspondeBusca("pepperl", ["PEPPERL FUCHS"])).toBe(true);
  });
  it("encontra pelo código", () => {
    expect(correspondeBusca("alm000023", ["X", "ALM000023"])).toBe(true);
  });
});
