import { describe, expect, it } from "vitest";
import { extrairCodigoAlm, normalizarEtiqueta } from "./leitura.js";

describe("extrairCodigoAlm", () => {
  it("aceita o código puro", () => {
    expect(extrairCodigoAlm("ALM000023")).toBe("ALM000023");
  });
  it("aceita minúsculas e espaços", () => {
    expect(extrairCodigoAlm("  alm000023\n")).toBe("ALM000023");
  });
  it("acha o código dentro de uma URL", () => {
    expect(extrairCodigoAlm("https://estoque.scgas/itens/ALM000007?x=1")).toBe("ALM000007");
  });
  it("não aceita número com dígitos a mais ou a menos", () => {
    expect(extrairCodigoAlm("ALM0000231")).toBeNull();
    expect(extrairCodigoAlm("ALM00023")).toBeNull();
  });
  it("não aceita ALM grudado em outra palavra", () => {
    expect(extrairCodigoAlm("XALM000023")).toBeNull();
  });
  it("devolve null para texto sem código", () => {
    expect(extrairCodigoAlm("7891234567895")).toBeNull();
  });
});

describe("normalizarEtiqueta", () => {
  it("ignora caixa e espaços nas pontas", () => {
    expect(normalizarEtiqueta(" mnt-123 ")).toBe("MNT-123");
  });
});
