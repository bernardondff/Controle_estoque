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
      { codigo: "ALM000501", numero: 501, nome: "FONTE DE ALIMENTAÇÃO 13.8V PAINEL AC COM NOME BEM COMPRIDO PARA CORTAR", categoria: "EST" },
      { codigo: "ALM000502", numero: 502, nome: "BATERIA ETIQUETA", categoria: "MNT", etiquetaMnt: "MNT-12345" },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

const pedir = (consulta: string, usuario = "u-admin") =>
  fetch(`${base}/etiquetas.pdf?${consulta}`, { headers: { "X-Usuario-Teste": usuario } });

describe("GET /api/etiquetas.pdf", () => {
  it("gera um PDF A4 com as etiquetas pedidas", async () => {
    const r = await pedir("codigos=ALM000501:2,ALM000502&inicio=3");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("x-etiquetas")).toBe("3");
    expect(r.headers.get("x-folhas")).toBe("1");
    const pdf = Buffer.from(await r.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toContain("/MediaBox [0 0 595.28 841.89]");
  });

  it("passa para a segunda folha quando não cabe", async () => {
    const r = await pedir("codigos=ALM000501:10,ALM000502:5&inicio=1");
    expect(r.headers.get("x-folhas")).toBe("2");
  });

  it("só o Administrador gera etiquetas", async () => {
    expect((await pedir("codigos=ALM000501", "u-operador")).status).toBe(403);
    expect((await pedir("codigos=ALM000501", "u-consulta")).status).toBe(403);
  });

  it("valida o pedido (400) e avisa item inexistente (404)", async () => {
    expect((await pedir("codigos=")).status).toBe(400);
    expect((await pedir("codigos=ALM000501&inicio=15")).status).toBe(400);
    const r = await pedir("codigos=ALM000501,ALM999999");
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ codigos: ["ALM999999"] });
  });
});
