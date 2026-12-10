import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { prisma } from "../repositorios/prisma.js";
import { criarUsuariosTeste } from "../../test/usuarios-teste.js";

let servidor: Server;
let base: string;

beforeAll(async () => {
  await criarUsuariosTeste();
  await prisma.item.create({ data: { codigo: "ALM000301", numero: 301, nome: "SENSOR LOGIN", categoria: "EST" } });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});
afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

type Opcoes = { cookie?: string; comoAdmin?: boolean; metodo?: string; corpo?: unknown };
async function chamar(caminho: string, o: Opcoes = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (o.cookie) headers.Cookie = o.cookie;
  if (o.comoAdmin) headers["X-Usuario-Teste"] = "u-admin";
  const r = await fetch(base + caminho, { method: o.metodo ?? (o.corpo ? "POST" : "GET"), headers, body: o.corpo ? JSON.stringify(o.corpo) : undefined });
  const texto = await r.text();
  return { status: r.status, corpo: texto ? JSON.parse(texto) : null, setCookie: r.headers.get("set-cookie") ?? "" };
}
const cookieDe = (setCookie: string) => setCookie.split(";")[0];

async function criarUsuario(nome: string, matricula: string, perfil = "OPERADOR") {
  const r = await chamar("/usuarios", { comoAdmin: true, corpo: { nome, matricula, perfil } });
  expect(r.status).toBe(201);
  return r.corpo as { usuario: { id: string; matricula: string }; senhaProvisoria: string };
}
async function entrar(matricula: string, senha: string, manterConectado = false) {
  return chamar("/auth/entrar", { corpo: { matricula, senha, manterConectado } });
}
/** Cria, entra com a provisória e define a senha definitiva. Devolve o cookie. */
async function usuarioPronto(nome: string, matricula: string, perfil = "OPERADOR", senha = "senha-definitiva-1") {
  const { usuario, senhaProvisoria } = await criarUsuario(nome, matricula, perfil);
  const cookie = cookieDe((await entrar(matricula, senhaProvisoria)).setCookie);
  expect((await chamar("/auth/trocar-senha", { cookie, corpo: { novaSenha: senha } })).status).toBe(200);
  return { id: usuario.id, cookie };
}

describe("login", () => {
  it("sem sessão → 401", async () => {
    expect((await chamar("/itens")).status).toBe(401);
  });

  it("primeiro acesso: só deixa criar a senha; depois libera", async () => {
    const { senhaProvisoria } = await criarUsuario("Ana Teste", " 4512 ");
    expect(senhaProvisoria).toMatch(/^\w{4}-\w{4}$/);

    const r = await entrar("4512", senhaProvisoria);
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({ precisaTrocarSenha: true, usuario: { matricula: "4512", perfil: "OPERADOR" } });
    const cookie = cookieDe(r.setCookie);

    expect((await chamar("/itens", { cookie })).corpo.codigo).toBe("TROCAR_SENHA");
    expect((await chamar("/auth/trocar-senha", { cookie, corpo: { novaSenha: "4512" } })).status).toBe(400);
    expect((await chamar("/auth/trocar-senha", { cookie, corpo: { novaSenha: senhaProvisoria } })).corpo.erro).toMatch(/provisória/);
    expect((await chamar("/auth/trocar-senha", { cookie, corpo: { novaSenha: "almoxarifado-26" } })).status).toBe(200);
    expect((await chamar("/itens", { cookie })).status).toBe(200);

    // a provisória não vale mais; a nova vale
    expect((await entrar("4512", senhaProvisoria)).status).toBe(401);
    expect((await entrar("4512", "almoxarifado-26")).status).toBe(200);
  });

  it("cookie httpOnly, Secure e SameSite; 'manter conectado' define validade de 30 dias", async () => {
    await usuarioPronto("Bia Teste", "5001");
    const curto = await entrar("5001", "senha-definitiva-1", false);
    expect(curto.setCookie).toMatch(/HttpOnly/i);
    expect(curto.setCookie).toMatch(/Secure/i);
    expect(curto.setCookie).toMatch(/SameSite=Lax/i);
    expect(curto.setCookie).not.toMatch(/Expires/i);
    const longo = await entrar("5001", "senha-definitiva-1", true);
    const expira = new Date(/Expires=([^;]+)/i.exec(longo.setCookie)![1]).getTime();
    expect(expira - Date.now()).toBeGreaterThan(29 * 24 * 3600 * 1000);
  });

  it("senha errada: mensagem genérica; 5 erros bloqueiam por 15 min, mesmo com a senha certa", async () => {
    await usuarioPronto("Caio Teste", "5002");
    const errada = await entrar("5002", "nao-e-essa");
    expect(errada.status).toBe(401);
    expect(errada.corpo.erro).toMatch(/Matrícula ou senha incorretos/);
    expect((await entrar("9999", "qualquer")).corpo.erro).toBe(errada.corpo.erro); // não revela se a matrícula existe

    for (let k = 0; k < 3; k++) await entrar("5002", "nao-e-essa");
    const quinta = await entrar("5002", "nao-e-essa");
    expect(quinta.status).toBe(429);
    expect(quinta.corpo.erro).toMatch(/15 min/);
    expect((await entrar("5002", "senha-definitiva-1")).status).toBe(429);
  });

  it("sair encerra a sessão", async () => {
    const { cookie } = await usuarioPronto("Davi Teste", "5003");
    expect((await chamar("/auth/sair", { cookie, metodo: "POST" })).status).toBe(204);
    expect((await chamar("/itens", { cookie })).status).toBe(401);
  });

  it("trocar senha depois do primeiro acesso exige a senha atual e encerra as outras sessões", async () => {
    const { cookie } = await usuarioPronto("Eva Teste", "5004");
    const outra = cookieDe((await entrar("5004", "senha-definitiva-1")).setCookie);
    expect((await chamar("/auth/trocar-senha", { cookie, corpo: { senhaAtual: "errada", novaSenha: "outra-senha-9" } })).status).toBe(400);
    expect((await chamar("/auth/trocar-senha", { cookie, corpo: { senhaAtual: "senha-definitiva-1", novaSenha: "outra-senha-9" } })).status).toBe(200);
    expect((await chamar("/itens", { cookie })).status).toBe(200);
    expect((await chamar("/itens", { cookie: outra })).status).toBe(401);
  });
});

describe("usuários (Administrador)", () => {
  it("só Administrador gerencia usuários", async () => {
    const { cookie } = await usuarioPronto("Fabi Teste", "6001");
    expect((await chamar("/usuarios", { cookie })).status).toBe(403);
    expect((await chamar("/usuarios", { comoAdmin: true })).status).toBe(200);
  });

  it("matrícula repetida → 409; matrícula inválida → 400", async () => {
    await criarUsuario("Gil Teste", "6002");
    expect((await chamar("/usuarios", { comoAdmin: true, corpo: { nome: "Outro", matricula: "6002", perfil: "CONSULTA" } })).status).toBe(409);
    expect((await chamar("/usuarios", { comoAdmin: true, corpo: { nome: "Outro", matricula: "a/b", perfil: "CONSULTA" } })).status).toBe(400);
  });

  it("trocar o perfil vale na hora", async () => {
    const { id, cookie } = await usuarioPronto("Hugo Teste", "6003");
    const mov = { item: "ALM000301", tipo: "INVENTARIO", quantidade: 2, almoxarifado: "central" };
    expect((await chamar("/movimentacoes", { cookie, corpo: mov })).status).toBe(201);
    await chamar(`/usuarios/${id}`, { comoAdmin: true, metodo: "PATCH", corpo: { perfil: "CONSULTA" } });
    expect((await chamar("/movimentacoes", { cookie, corpo: mov })).status).toBe(403);
  });

  it("desativar derruba a sessão; com a senha certa, avisa que está desativado", async () => {
    const { id, cookie } = await usuarioPronto("Iara Teste", "6004");
    await chamar(`/usuarios/${id}`, { comoAdmin: true, metodo: "PATCH", corpo: { ativo: false } });
    expect((await chamar("/itens", { cookie })).status).toBe(401);
    const r = await entrar("6004", "senha-definitiva-1");
    expect(r.status).toBe(403);
    expect(r.corpo.erro).toMatch(/desativado/);
    expect((await entrar("6004", "errada")).status).toBe(401); // sem a senha, não revela
  });

  it("redefinir senha: nova provisória, desbloqueia e derruba a sessão antiga", async () => {
    const { id, cookie } = await usuarioPronto("Juca Teste", "6005");
    for (let k = 0; k < 5; k++) await entrar("6005", "errada");
    const r = await chamar(`/usuarios/${id}/redefinir-senha`, { comoAdmin: true, metodo: "POST" });
    expect(r.status).toBe(200);
    expect((await chamar("/itens", { cookie })).status).toBe(401);
    const novo = await entrar("6005", r.corpo.senhaProvisoria);
    expect(novo.status).toBe(200);
    expect(novo.corpo.precisaTrocarSenha).toBe(true);
  });

  it("o Administrador não pode desativar nem rebaixar a si mesmo", async () => {
    expect((await chamar("/usuarios/u-admin", { comoAdmin: true, metodo: "PATCH", corpo: { ativo: false } })).status).toBe(422);
    expect((await chamar("/usuarios/u-admin", { comoAdmin: true, metodo: "PATCH", corpo: { perfil: "OPERADOR" } })).status).toBe(422);
  });

  it("a lista nunca expõe hash de senha", async () => {
    const r = await chamar("/usuarios", { comoAdmin: true });
    expect(JSON.stringify(r.corpo)).not.toMatch(/scrypt|senhaHash/);
  });
});
