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
      { codigo: "ALM000201", numero: 201, nome: "SENSOR MOV", categoria: "EST", estoqueMinimo: 2 },
      { codigo: "ALM000202", numero: 202, nome: "BATERIA MOV", categoria: "MNT" },
      { codigo: "ALM000203", numero: 203, nome: "FORA DE USO", categoria: "EST", ativo: false },
      { codigo: "ALM000204", numero: 204, nome: "CONCORRENCIA", categoria: "EST" },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

// Inventário de quem não é Administrador fica pendente (RN11): os inventários daqui são do Admin.
function enviar(corpo: Record<string, unknown>, usuario = corpo.tipo === "INVENTARIO" ? "u-admin" : "u-operador") {
  return fetch(`${base}/movimentacoes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Usuario-Teste": usuario },
    body: JSON.stringify({ almoxarifado: "central", ...corpo }),
  });
}

const saida = (quantidade: number, item = "ALM000201") => ({
  item, tipo: "SAIDA", quantidade, estacao: "ERP-123", os: "OS-2026-0456", motivo: "Manutenção corretiva",
});

describe("POST /api/movimentacoes", () => {
  it("RN01: saída sem saldo é recusada com 409 e o saldo atual", async () => {
    const r = await enviar(saida(1));
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ saldo: 0 });
  });

  it("inventário inicial grava saldo e diferença (RN06)", async () => {
    const r = await enviar({ item: "ALM000201", tipo: "INVENTARIO", quantidade: 5 });
    expect(r.status).toBe(201);
    const corpo = await r.json();
    expect(corpo).toMatchObject({ saldo: 5, situacao: "ok" });
    expect(corpo.movimentacao).toMatchObject({
      saldoAnterior: 0, saldoPosterior: 5, motivo: "Inventário", usuario: { id: "u-admin" },
      almoxarifado: { id: "central", nome: "Almoxarifado central" }, situacao: null,
    });
    expect(corpo.pendente).toBe(false);
    expect(corpo.alerta).toBeUndefined();
  });

  it("saída grava usuário e data do servidor, e avisa quando chega ao mínimo (RN07)", async () => {
    const r = await enviar({ ...saida(3), usuario: "u-admin", dataHora: "2000-01-01" });
    expect(r.status).toBe(201);
    const corpo = await r.json();
    expect(corpo).toMatchObject({ saldo: 2, situacao: "critico", alerta: "critico" });
    expect(corpo.movimentacao.usuario.id).toBe("u-operador");
    expect(new Date(corpo.movimentacao.dataHora).getFullYear()).toBeGreaterThan(2000);
  });

  it("entrada soma", async () => {
    const r = await enviar({ item: "ALM000201", tipo: "ENTRADA", quantidade: 4, motivo: "Compra / recebimento", os: "NF 123" });
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ saldo: 6, situacao: "ok" });
  });

  it("saída que zera o saldo avisa 'zerado'", async () => {
    const r = await enviar(saida(6));
    expect(await r.json()).toMatchObject({ saldo: 0, situacao: "zerado", alerta: "zerado" });
  });

  it("RN02: saída sem estação e OS → 400 com mensagem por campo", async () => {
    const r = await enviar({ item: "ALM000201", tipo: "SAIDA", quantidade: 1, motivo: "Descarte" });
    expect(r.status).toBe(400);
    const corpo = await r.json();
    expect(Object.keys(corpo.campos)).toEqual(["estacao", "os"]);
  });

  it("RN03: item MNT → 422", async () => {
    const r = await enviar({ item: "ALM000202", tipo: "INVENTARIO", quantidade: 1 });
    expect(r.status).toBe(422);
  });

  it("item inativo → 422 e item inexistente → 404", async () => {
    expect((await enviar({ item: "ALM000203", tipo: "INVENTARIO", quantidade: 1 })).status).toBe(422);
    expect((await enviar({ item: "ALM999998", tipo: "INVENTARIO", quantidade: 1 })).status).toBe(404);
  });

  it("perfil Consulta → 403", async () => {
    const r = await enviar({ item: "ALM000201", tipo: "INVENTARIO", quantidade: 1 }, "u-consulta");
    expect(r.status).toBe(403);
  });

  it("JSON malformado → 400", async () => {
    const r = await fetch(`${base}/movimentacoes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
    expect(r.status).toBe(400);
  });

  it("concorrência: saídas simultâneas nunca deixam o saldo negativo", async () => {
    await enviar({ item: "ALM000204", tipo: "INVENTARIO", quantidade: 3 });
    const respostas = await Promise.all(Array.from({ length: 6 }, () => enviar(saida(1, "ALM000204"))));
    const status = respostas.map((r) => r.status).sort();
    expect(status).toEqual([201, 201, 201, 409, 409, 409]);
    const ultima = await prisma.movimentacao.findFirst({ where: { itemCodigo: "ALM000204" }, orderBy: { dataHora: "desc" } });
    expect(ultima?.saldoPosterior).toBe(0);
    expect((await (await fetch(`${base}/itens/ALM000204`, { headers: { "X-Usuario-Teste": "u-consulta" } })).json()).item.saldo).toBe(0);
    const movs = await prisma.movimentacao.findMany({ where: { itemCodigo: "ALM000204" }, orderBy: { dataHora: "asc" } });
    // cada lançamento parte do saldo do anterior
    for (let k = 1; k < movs.length; k++) expect(movs[k].saldoAnterior).toBe(movs[k - 1].saldoPosterior);
  });
});

describe("GET /api/estacoes", () => {
  it("sugere estações já usadas em saídas, filtrando pela busca", async () => {
    const r = await fetch(`${base}/estacoes?busca=erp`, { headers: { "X-Usuario-Teste": "u-consulta" } });
    expect(await r.json()).toEqual([{ valor: "ERP-123", detalhe: null }]);
  });
});
