import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../repositorios/prisma.js";
import { listarItensComSaldo } from "./estoque.js";

beforeAll(async () => {
  await prisma.usuario.create({ data: { id: "u1", nome: "Teste", email: "t@t", perfil: "ADMIN" } });
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000001", numero: 1, nome: "SENSOR A", categoria: "EST", estoqueMinimo: 2 },
      { codigo: "ALM000002", numero: 2, nome: "SENSOR B", categoria: "EST" },
      { codigo: "ALM000003", numero: 3, nome: "TDL", categoria: "MNT" },
      { codigo: "ALM000004", numero: 4, nome: "INATIVO", categoria: "EST", ativo: false },
    ],
  });
  const base = { usuarioId: "u1", motivo: "Teste" };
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
