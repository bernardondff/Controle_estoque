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
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000401", numero: 401, nome: "ESTORNO SAIDA", categoria: "EST", estoqueMinimo: 5 },
      { codigo: "ALM000402", numero: 402, nome: "ESTORNO ENTRADA", categoria: "EST" },
      { codigo: "ALM000403", numero: 403, nome: "ESTORNO INVENTARIO", categoria: "EST" },
      { codigo: "ALM000404", numero: 404, nome: "ESTORNO FORA DE USO", categoria: "EST" },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

async function lancar(corpo: Record<string, unknown>): Promise<string> {
  const r = await fetch(`${base}/movimentacoes`, {
    method: "POST",
    // Inventário de Operador ficaria pendente (RN11): os inventários daqui são do Admin.
    headers: { "Content-Type": "application/json", "X-Usuario-Teste": corpo.tipo === "INVENTARIO" ? "u-admin" : "u-operador" },
    body: JSON.stringify({ almoxarifado: "central", ...corpo }),
  });
  expect(r.status).toBe(201);
  return (await r.json()).movimentacao.id;
}

const inventario = (item: string, quantidade: number) => lancar({ item, tipo: "INVENTARIO", quantidade });
const saida = (item: string, quantidade: number) =>
  lancar({ item, tipo: "SAIDA", quantidade, estacao: "ERP-123", os: "OS-1", motivo: "Instalação nova" });
const entrada = (item: string, quantidade: number) =>
  lancar({ item, tipo: "ENTRADA", quantidade, estacao: "Fornecedor", os: "NF 1", motivo: "Compra / recebimento" });

function estornar(id: string, motivo: unknown = "Lançado no item errado", usuario = "u-admin") {
  return fetch(`${base}/movimentacoes/${id}/estorno`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Usuario-Teste": usuario },
    body: JSON.stringify({ motivo }),
  });
}

describe("POST /api/movimentacoes/:id/estorno", () => {
  let idSaida: string;
  let idEstorno: string;

  it("só o Administrador estorna (403 para Consulta e Operador)", async () => {
    await inventario("ALM000401", 8);
    idSaida = await saida("ALM000401", 2);
    expect((await estornar(idSaida, "x", "u-consulta")).status).toBe(403);
    expect((await estornar(idSaida, "Engano", "u-operador")).status).toBe(403);
  });

  it("exige motivo (400 com mensagem do campo)", async () => {
    const r = await estornar(idSaida, "");
    expect(r.status).toBe(400);
    expect((await r.json()).campos.motivo).toBeTruthy();
  });

  it("estorno de saída devolve as peças, liga ao original e grava quem estornou", async () => {
    await saida("ALM000401", 1); // outra saída depois: o estorno vale sobre o saldo de agora (5)
    const r = await estornar(idSaida, "Lançado no item errado");
    expect(r.status).toBe(201);
    const corpo = await r.json();
    expect(corpo).toMatchObject({ saldo: 7, situacao: "ok" });
    expect(corpo.movimentacao).toMatchObject({
      tipo: "ESTORNO", quantidade: 2, saldoAnterior: 5, saldoPosterior: 7, estornoDe: idSaida,
      motivo: "Lançado no item errado", estacao: "ERP-123", os: "OS-1", usuario: { id: "u-admin" },
    });
    expect(corpo.movimentacao.observacao).toMatch(/^Estorno da saída de \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    idEstorno = corpo.movimentacao.id;
  });

  it("o histórico marca o original como estornado", async () => {
    const r = await fetch(`${base}/movimentacoes?item=ALM000401`, { headers: { "X-Usuario-Teste": "u-consulta" } });
    const { movimentacoes: linhas } = await r.json();
    expect(linhas.find((m: { id: string }) => m.id === idSaida).estornada).toBe(true);
  });

  it("não estorna duas vezes (409) nem estorna um estorno (422)", async () => {
    expect((await estornar(idSaida)).status).toBe(409);
    expect((await estornar(idEstorno)).status).toBe(422);
  });

  it("dois estornos simultâneos do mesmo lançamento: só um passa", async () => {
    const id = await saida("ALM000401", 1);
    const respostas = await Promise.all([estornar(id), estornar(id), estornar(id)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  it("RN01: estorno de entrada que deixaria o saldo negativo é recusado com o saldo atual", async () => {
    const id = await entrada("ALM000402", 4);
    await saida("ALM000402", 3);
    const r = await estornar(id);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ saldo: 1 });
  });

  it("estorno de inventário desfaz a diferença; inventário sem diferença não tem o que estornar", async () => {
    await inventario("ALM000403", 8);
    const id = await inventario("ALM000403", 7);
    const r = await estornar(id, "Contagem errada");
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ saldo: 8, movimentacao: { quantidade: 1, observacao: expect.stringMatching(/^Estorno do inventário/) } });

    const igual = await inventario("ALM000403", 8);
    expect((await estornar(igual)).status).toBe(422);
  });

  it("item fora de uso não recebe estorno (422)", async () => {
    await inventario("ALM000404", 3);
    const id = await saida("ALM000404", 1);
    await prisma.item.update({ where: { codigo: "ALM000404" }, data: { ativo: false } });
    const r = await estornar(id);
    expect(r.status).toBe(422);
    expect((await r.json()).erro).toMatch(/fora de uso/);
  });

  it("movimentação inexistente: 404", async () => {
    expect((await estornar("00000000-0000-0000-0000-000000000000")).status).toBe(404);
  });
});
