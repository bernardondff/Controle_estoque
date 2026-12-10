import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../repositorios/prisma.js";
import { criarUsuariosTeste } from "../../test/usuarios-teste.js";

let servidor: Server;
let base: string;

// Lançamentos gravados direto no banco, com datas fixas, para testar os filtros de período.
const mov = (
  id: string, itemCodigo: string, dataHora: string,
  extra: Pick<Prisma.MovimentacaoCreateManyInput, "tipo"> & Partial<Prisma.MovimentacaoCreateManyInput>,
): Prisma.MovimentacaoCreateManyInput => ({
  id, itemCodigo, dataHora: new Date(dataHora), usuarioId: "u-operador", saldoAnterior: 0, saldoPosterior: 0,
  quantidade: 1, motivo: "Outro", almoxarifadoId: "central", ...extra,
});

beforeAll(async () => {
  await criarUsuariosTeste();
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000301", numero: 301, nome: "PEPERL FUCHS", categoria: "EST", estoqueMinimo: 1 },
      { codigo: "ALM000302", numero: 302, nome: "PEPPERL FUCHS", categoria: "EST" },
      { codigo: "ALM000303", numero: 303, nome: "SENSOR DE PRESSÃO 0-10BAR", categoria: "EST", local: "Prat. A; nível 2" },
      { codigo: "ALM000304", numero: 304, nome: "BATERIA", categoria: "MNT" },
    ],
  });
  await prisma.movimentacao.createMany({
    data: [
      // 07/12 23:30 em São Paulo = 08/12 02:30 UTC: conta como dia 07.
      mov("m1", "ALM000301", "2026-12-08T02:30:00Z", { tipo: "INVENTARIO", quantidade: 5, saldoPosterior: 5, motivo: "Inventário" }),
      mov("m2", "ALM000301", "2026-12-08T12:00:00Z", {
        tipo: "SAIDA", quantidade: 2, saldoAnterior: 5, saldoPosterior: 3, estacao: "ERP-123", os: "OS-2026-0456",
        motivo: "Manutenção corretiva", observacao: '=SOMA(1;2) "teste"', usuarioId: "u-admin",
      }),
      mov("m3", "ALM000302", "2026-12-08T13:00:00Z", { tipo: "ENTRADA", quantidade: 4, saldoPosterior: 4, estacao: "Fornecedor X", os: "NF 18.204", motivo: "Compra / recebimento" }),
      mov("m4", "ALM000303", "2026-12-08T14:00:00Z", { tipo: "INVENTARIO", quantidade: 2, saldoPosterior: 2, motivo: "Inventário" }),
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

const get = (caminho: string, usuario = "u-consulta") => fetch(`${base}${caminho}`, { headers: { "X-Usuario-Teste": usuario } });
const ids = async (caminho: string) => ((await (await get(caminho)).json()).movimentacoes as { id: string }[]).map((m) => m.id);

describe("GET /api/movimentacoes", () => {
  it("Consulta vê o histórico, do mais recente ao mais antigo, com item, foto e usuário", async () => {
    const r = await get("/movimentacoes");
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(corpo).toMatchObject({ total: 4, pagina: 1, porPagina: 50 });
    expect(corpo.movimentacoes.map((m: { id: string }) => m.id)).toEqual(["m4", "m3", "m2", "m1"]);
    expect(corpo.movimentacoes[2]).toMatchObject({
      item: { codigo: "ALM000301", nome: "PEPERL FUCHS", foto: null },
      usuario: { id: "u-admin", nome: "Admin teste" },
      estacao: "ERP-123", os: "OS-2026-0456", estornada: false,
    });
  });

  it("sem sessão: 401", async () => {
    expect((await fetch(`${base}/movimentacoes`)).status).toBe(401);
  });

  it("período em dias inteiros no fuso de São Paulo", async () => {
    expect(await ids("/movimentacoes?de=2026-12-07&ate=2026-12-07")).toEqual(["m1"]);
    expect(await ids("/movimentacoes?de=2026-12-08")).toEqual(["m4", "m3", "m2"]);
  });

  it("filtra por item: código exato ou nome (nomes parecidos são itens diferentes — RN09)", async () => {
    expect(await ids("/movimentacoes?item=ALM000302")).toEqual(["m3"]);
    expect(await ids("/movimentacoes?item=peperl")).toEqual(["m2", "m1"]);
    expect(await ids("/movimentacoes?item=pressao")).toEqual(["m4"]); // sem acento encontra "PRESSÃO"
    expect(await ids("/movimentacoes?item=nada-parecido")).toEqual([]);
  });

  it("filtra por tipo, estação, OS e usuário", async () => {
    expect(await ids("/movimentacoes?tipo=INVENTARIO")).toEqual(["m4", "m1"]);
    expect(await ids("/movimentacoes?estacao=erp-1")).toEqual(["m2"]);
    expect(await ids("/movimentacoes?os=18.204")).toEqual(["m3"]);
    expect(await ids("/movimentacoes?usuario=u-admin")).toEqual(["m2"]);
  });

  it("pagina sem repetir nem pular linhas", async () => {
    const p1 = await (await get("/movimentacoes?porPagina=3")).json();
    const p2 = await (await get("/movimentacoes?porPagina=3&pagina=2")).json();
    expect(p1.total).toBe(4);
    expect([...p1.movimentacoes, ...p2.movimentacoes].map((m: { id: string }) => m.id)).toEqual(["m4", "m3", "m2", "m1"]);
  });

  it("filtros inválidos: 400 com mensagem por campo", async () => {
    const r = await get("/movimentacoes?de=2026-13-01&tipo=X&porPagina=0");
    expect(r.status).toBe(400);
    const { campos } = await r.json();
    expect(Object.keys(campos)).toEqual(expect.arrayContaining(["de", "tipo", "porPagina"]));
    expect(campos.de).toMatch(/data válida/);
  });

  it("lista de usuários do filtro traz só quem movimentou", async () => {
    const r = await get("/movimentacoes/usuarios");
    expect(await r.json()).toEqual([
      { id: "u-admin", nome: "Admin teste" },
      { id: "u-operador", nome: "Operador teste" },
    ]);
  });
});

describe("exportação CSV", () => {
  it("movimentações: BOM, ';', datas locais, filtros aplicados e fórmula neutralizada", async () => {
    const r = await get("/exportar/movimentacoes.csv?item=ALM000301");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/text\/csv; charset=utf-8/);
    expect(r.headers.get("content-disposition")).toMatch(/attachment; filename="movimentacoes-\d{4}-\d{2}-\d{2}\.csv"/);
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const linhas = new TextDecoder().decode(bytes).replace(/^﻿/, "").trimEnd().split("\r\n");
    expect(linhas[0]).toBe(
      "Data/hora;Tipo;Código;Item;Almoxarifado;Destino;Quantidade;Variação no total;Saldo anterior (almox.);Saldo posterior (almox.);" +
        "Estação / origem;OS / NF;Motivo;Observação;Usuário;Situação;Decidido por;Decidido em;Motivo da rejeição;Estornada;Estorno de;ID",
    );
    expect(linhas).toHaveLength(3);
    expect(linhas[1]).toBe(
      `08/12/2026 09:00;Saída;ALM000301;PEPERL FUCHS;Almoxarifado central;;2;-2;5;3;ERP-123;OS-2026-0456;Manutenção corretiva;"'=SOMA(1;2) ""teste""";Admin teste;Sem aprovação;;;;Não;;m2`,
    );
    expect(linhas[2]).toMatch(/^07\/12\/2026 23:30;Inventário;ALM000301;/);
  });

  it("saldo: só itens de estoque, uma coluna por almoxarifado, níveis e situação por extenso", async () => {
    await prisma.almoxarifado.create({ data: { id: "veiculo-norte", nome: "Veículo Norte" } });
    const r = await get("/exportar/saldo.csv");
    expect(r.headers.get("content-disposition")).toMatch(/filename="saldo-/);
    const linhas = (await r.text()).replace(/^﻿/, "").trimEnd().split("\r\n");
    expect(linhas).toEqual([
      "Código;Item;Descrição;Local;Saldo — Almoxarifado central;Saldo — Veículo Norte;Saldo total;Reservado;Mínimo;Ponto de reposição;Máximo;Situação;Exige aprovação",
      "ALM000301;PEPERL FUCHS;;;3;0;3;0;1;;;Em estoque;Não",
      "ALM000302;PEPPERL FUCHS;;;4;0;4;0;;;;Em estoque;Não",
      'ALM000303;SENSOR DE PRESSÃO 0-10BAR;;"Prat. A; nível 2";2;0;2;0;;;;Em estoque;Não',
    ]);
  });

  it("filtro inválido na exportação também dá 400", async () => {
    expect((await get("/exportar/movimentacoes.csv?ate=ontem")).status).toBe(400);
  });
});
