import { describe, expect, it } from "vitest";
import { conferirSenha, gerarHash, gerarSenhaProvisoria, normalizarMatricula, problemaNaSenhaNova } from "./senha.js";

describe("senha", () => {
  it("confere a senha certa e recusa a errada", async () => {
    const h = await gerarHash("caixa-azul-42");
    expect(h).not.toContain("caixa-azul-42");
    expect(await conferirSenha("caixa-azul-42", h)).toBe(true);
    expect(await conferirSenha("caixa-azul-43", h)).toBe(false);
  });
  it("duas gravações da mesma senha geram hashes diferentes (sal)", async () => {
    expect(await gerarHash("mesma-senha")).not.toBe(await gerarHash("mesma-senha"));
  });
  it("hash inválido ou ausente nunca confere", async () => {
    expect(await conferirSenha("!", "!")).toBe(false);
    expect(await conferirSenha("qualquer", null)).toBe(false);
  });
  it("senha provisória no formato XXXX-XXXX, sem caracteres ambíguos", () => {
    for (let k = 0; k < 50; k++) expect(gerarSenhaProvisoria()).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });
  it("regras da senha nova", () => {
    expect(problemaNaSenhaNova("curta", "123")).toMatch(/8 caracteres/);
    expect(problemaNaSenhaNova("00451200", "00451200")).toMatch(/matrícula/);
    expect(problemaNaSenhaNova("almoxarifado-2026", "004512")).toBeNull();
  });
  it("matrícula sem espaços e em maiúsculas", () => {
    expect(normalizarMatricula(" ab 12 ")).toBe("AB12");
  });
});
