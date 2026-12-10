import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../repositorios/prisma.js";
import { listarItensComSaldo } from "./estoque.js";
import { fichaDoItem } from "./ficha.js";

beforeAll(async () => {
  await prisma.usuario.create({ data: { id: "u1", nome: "Teste", matricula: "U1", senhaHash: "!", perfil: "ADMIN" } });
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000001", numero: 1, nome: "SENSOR A", categoria: "EST", estoqueMinimo: 2 },
      { codigo: "ALM000002", numero: 2, nome: "SENSOR B", categoria: "EST" },
      { codigo: "ALM000003", numero: 3, nome: "TDL", categoria: "MNT" },
      { codigo: "ALM000004", numero: 4, nome: "INATIVO", categoria: "EST", ativo: false },
    ],
  });
  const base = { usuarioId: "u1", motivo: "Teste", almoxarifadoId: "central" };
  await prisma.movimentacao.createMany({
    data: [
      { ...base, itemCodigo: "ALM000001", tipo: "INVENTARIO", quantidade: 5, saldoAnterior: 0, saldoPosterior: 5, dataHora: new Date("2026-12-01T10:00:00Z") },
      { ...base, itemCodigo: "ALM000001", tipo: "SAIDA", quantidade: 3, saldoAnterior: 5, saldoPosterior: 2, dataHora: new Date("2026-12-02T10:00:00Z") },
      { ...base, itemCodigo: "ALM000002", tipo: "ENTRADA", quantidade: 4, saldoAnterior: 0, saldoPosterior: 4, dataHora: new Date("2026-12-01T10:00:00Z") },
    ],
  });
});

describe("listarItensComSaldo", () => {
  it("usa a movimentação mais recente como saldo e aplica RN07", async () => {
    const itens = await listarItensComSaldo({ categoria: "EST" });
    const a = itens.find((i) => i.codigo === "ALM000001")!;
    const b = itens.find((i) => i.codigo === "ALM000002")!;
    expect(a.saldo).toBe(2);
    expect(a.situacao).toBe("critico");
    expect(b.saldo).toBe(4);
    expect(b.situacao).toBe("ok");
  });

  it("não lista itens inativos (RN04)", async () => {
    const itens = await listarItensComSaldo();
    expect(itens.map((i) => i.codigo)).not.toContain("ALM000004");
  });

  it("item MNT não tem saldo nem situação (RN03)", async () => {
    const [tdl] = await listarItensComSaldo({ categoria: "MNT" });
    expect(tdl.saldo).toBeNull();
    expect(tdl.situacao).toBeNull();
  });

  it("filtro alerta traz só críticos e zerados", async () => {
    const itens = await listarItensComSaldo({ situacao: "alerta" });
    expect(itens.map((i) => i.codigo)).toEqual(["ALM000001"]);
  });
});

describe("fichaDoItem", () => {
  beforeAll(async () => {
    await prisma.item.create({
      data: {
        codigo: "ALM000005", numero: 5, nome: "FICHA", categoria: "EST",
        fotos: { create: [{ caminho: "itens/b.jpg", ordem: 2 }, { caminho: "itens/a.jpg", ordem: 1 }] },
      },
    });
    // 14 entradas de 1 em 1, uma por dia: saldo final 14
    await prisma.movimentacao.createMany({
      data: Array.from({ length: 14 }, (_, k) => ({
        itemCodigo: "ALM000005", tipo: "ENTRADA" as const, quantidade: 1, saldoAnterior: k, saldoPosterior: k + 1,
        usuarioId: "u1", almoxarifadoId: "central", motivo: "Compra / recebimento", dataHora: new Date(Date.UTC(2026, 10, k + 1)),
      })),
    });
  });

  it("traz fotos em ordem, saldo, situação e só as 12 últimas movimentações (mais recente primeiro)", async () => {
    const f = (await fichaDoItem("ALM000005"))!;
    expect(f.item.fotos.map((x) => x.url)).toEqual(["/api/fotos/itens/a.jpg", "/api/fotos/itens/b.jpg"]);
    expect(f.item.saldo).toBe(14);
    expect(f.item.situacao).toBe("ok");
    expect(f.movimentacoes).toHaveLength(12);
    expect(f.movimentacoes[0].saldoPosterior).toBe(14);
    expect(f.movimentacoes[0].usuario.nome).toBe("Teste");
  });

  it("item MNT vem sem saldo e sem movimentações (RN03)", async () => {
    const f = (await fichaDoItem("ALM000003"))!;
    expect(f.item.saldo).toBeNull();
    expect(f.movimentacoes).toEqual([]);
  });

  it("item inexistente devolve null", async () => {
    expect(await fichaDoItem("ALM999999")).toBeNull();
  });
});
