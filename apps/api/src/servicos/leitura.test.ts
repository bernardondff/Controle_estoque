import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../repositorios/prisma.js";
import { resolverLeitura } from "./leitura.js";

// Códigos 1xx para não colidir com os outros testes (o banco de teste é compartilhado).
beforeAll(async () => {
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000101", numero: 101, nome: "SENSOR LEITURA", categoria: "EST" },
      { codigo: "ALM000102", numero: 102, nome: "BATERIA LEITURA", categoria: "MNT", etiquetaMnt: "MNT-4471" },
      { codigo: "ALM000103", numero: 103, nome: "ANTIGO", categoria: "EST", ativo: false },
    ],
  });
  await prisma.fotoItem.create({ data: { itemCodigo: "ALM000101", caminho: "itens/l.jpg", ordem: 1 } });
});

describe("resolverLeitura", () => {
  it("resolve o código ALM lido, com foto", async () => {
    const item = await resolverLeitura("alm000101");
    expect(item).toMatchObject({ codigo: "ALM000101", categoria: "EST", foto: "/api/fotos/itens/l.jpg", origem: "codigo" });
  });

  it("resolve o código dentro de uma URL", async () => {
    expect((await resolverLeitura("https://x/itens/ALM000101"))?.codigo).toBe("ALM000101");
  });

  it("resolve pelo nº da etiqueta MNT", async () => {
    const item = await resolverLeitura(" mnt-4471 ");
    expect(item).toMatchObject({ codigo: "ALM000102", categoria: "MNT", origem: "etiqueta_mnt" });
  });

  it("devolve item inativo (a ficha mostra que saiu de uso)", async () => {
    expect((await resolverLeitura("ALM000103"))?.ativo).toBe(false);
  });

  it("devolve null quando nada corresponde", async () => {
    expect(await resolverLeitura("ALM999999")).toBeNull();
    expect(await resolverLeitura("7891234567895")).toBeNull();
  });
});
