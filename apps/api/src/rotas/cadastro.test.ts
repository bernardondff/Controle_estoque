import fs from "node:fs";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { PASTA_UPLOADS } from "../config.js";
import { prisma } from "../repositorios/prisma.js";
import { criarUsuariosTeste } from "../../test/usuarios-teste.js";

let servidor: Server;
let base: string;

beforeAll(async () => {
  await criarUsuariosTeste();
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000401", numero: 401, nome: "PEPERL FUCHS", categoria: "EST" },
      { codigo: "ALM000402", numero: 402, nome: "BATERIA MNT", categoria: "MNT" },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

function pedir(metodo: string, caminho: string, corpo?: unknown, usuario = "u-admin") {
  return fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { "X-Usuario-Teste": usuario, ...(corpo !== undefined && { "Content-Type": "application/json" }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

function enviarFoto(codigo: string, conteudo: Buffer, tipo = "image/png", usuario = "u-admin") {
  const form = new FormData();
  form.append("foto", new Blob([new Uint8Array(conteudo)], { type: tipo }), "foto.png");
  return fetch(`${base}/itens/${codigo}/fotos`, { method: "POST", headers: { "X-Usuario-Teste": usuario }, body: form });
}

/** Imagem grande com ruído (comprime mal), como uma foto de tablet. */
async function fotoGrande(largura = 3000, altura = 2000) {
  const ruido = Buffer.alloc(largura * altura * 3);
  for (let i = 0; i < ruido.length; i++) ruido[i] = (i * 2654435761) >>> 24;
  return sharp(ruido, { raw: { width: largura, height: altura, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

describe("cadastro de itens (RN04, RN08)", () => {
  it("só Administrador cadastra: Operador e Consulta recebem 403", async () => {
    for (const u of ["u-operador", "u-consulta"]) {
      expect((await pedir("POST", "/itens", { nome: "Teste", categoria: "EST" }, u)).status).toBe(403);
      expect((await pedir("GET", "/cadastro/itens", undefined, u)).status).toBe(403);
    }
  });

  it("propõe e gera o próximo código sequencial; o cliente não escolhe o código", async () => {
    expect(await (await pedir("GET", "/cadastro/proximo-codigo")).json()).toEqual({ codigo: "ALM000403" });
    expect((await pedir("POST", "/itens", { nome: "Novo", categoria: "EST", codigo: "ALM000001" })).status).toBe(400);

    const r = await pedir("POST", "/itens", { nome: "  Sensor   novo ", categoria: "EST", estoqueMinimo: 2, local: "Prat. B" });
    expect(r.status).toBe(201);
    const { item } = await r.json();
    expect(item).toMatchObject({ codigo: "ALM000403", nome: "Sensor novo", estoqueMinimo: 2, local: "Prat. B", saldo: 0, situacao: "zerado", ativo: true });
  });

  it("item MNT nasce sem mínimo nem local, com a etiqueta MNT", async () => {
    const r = await pedir("POST", "/itens", { nome: "Controlador novo", categoria: "MNT", estoqueMinimo: 5, local: "A1", etiquetaMnt: " 77.123 " });
    const { item } = await r.json();
    expect(item).toMatchObject({ codigo: "ALM000404", categoria: "MNT", estoqueMinimo: 0, local: null, etiquetaMnt: "77.123", saldo: null });
  });

  it("validação com mensagem por campo", async () => {
    const r = await pedir("POST", "/itens", { nome: "", categoria: "X" });
    expect(r.status).toBe(400);
    const { campos } = await r.json();
    expect(Object.keys(campos)).toEqual(expect.arrayContaining(["nome", "categoria"]));
  });

  it("avisa sobre nomes parecidos (RN09), sem contar o próprio item", async () => {
    const r = await (await pedir("GET", "/cadastro/parecidos?nome=PEPPERL%20FUCHS")).json();
    expect(r.map((i: { codigo: string }) => i.codigo)).toEqual(["ALM000401"]);
    expect(await (await pedir("GET", "/cadastro/parecidos?nome=PEPERL%20FUCHS&exceto=ALM000401")).json()).toEqual([]);
  });

  it("edita cadastro e mínimo; a situação segue o novo mínimo", async () => {
    await prisma.movimentacao.create({
      data: { itemCodigo: "ALM000401", tipo: "INVENTARIO", quantidade: 3, saldoAnterior: 0, saldoPosterior: 3, usuarioId: "u-admin", motivo: "Inventário", almoxarifadoId: "central" },
    });
    const r = await pedir("PATCH", "/itens/ALM000401", { estoqueMinimo: 3, descricao: "Isolador\nmodelo X" });
    expect(r.status).toBe(200);
    expect((await r.json()).item).toMatchObject({ estoqueMinimo: 3, descricao: "Isolador\nmodelo X", saldo: 3, situacao: "critico" });
  });

  it("categoria não muda depois que o item tem movimentações", async () => {
    const r = await pedir("PATCH", "/itens/ALM000401", { categoria: "MNT" });
    expect(r.status).toBe(409);
    expect((await r.json()).campos.categoria).toMatch(/movimentações/);
    // Sem movimentações, muda.
    expect((await pedir("PATCH", "/itens/ALM000403", { categoria: "MNT" })).status).toBe(200);
  });

  it("fora de uso: sai do estoque, continua na ficha e no cadastro (RN04: nunca apaga)", async () => {
    expect((await pedir("PATCH", "/itens/ALM000401", { ativo: false })).status).toBe(200);
    const estoque = await (await pedir("GET", "/itens")).json();
    expect(estoque.some((i: { codigo: string }) => i.codigo === "ALM000401")).toBe(false);
    expect((await (await pedir("GET", "/itens/ALM000401")).json()).item.ativo).toBe(false);
    const cadastro = await (await pedir("GET", "/cadastro/itens")).json();
    expect(cadastro.find((i: { codigo: string }) => i.codigo === "ALM000401")).toMatchObject({ ativo: false, temMovimentacoes: true });
    // E o código não é reutilizado.
    expect(await (await pedir("GET", "/cadastro/proximo-codigo")).json()).toEqual({ codigo: "ALM000405" });
  });

  it("item inexistente: 404", async () => {
    expect((await pedir("PATCH", "/itens/ALM999999", { nome: "X Y" })).status).toBe(404);
  });
});

describe("fotos do item", () => {
  it("reduz para até 1200 px e menos de 300 KB, em JPEG", async () => {
    const original = await fotoGrande();
    expect(original.length).toBeGreaterThan(1_000_000);
    const r = await enviarFoto("ALM000402", original);
    expect(r.status).toBe(201);
    const foto = await r.json();
    expect(foto).toMatchObject({ ordem: 1, url: expect.stringMatching(/^\/api\/fotos\/itens\/ALM000402-.+\.jpg$/) });

    const arquivo = path.join(PASTA_UPLOADS, foto.url.replace("/api/fotos/", ""));
    const meta = await sharp(arquivo).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(1200);
    expect(fs.statSync(arquivo).size).toBeLessThan(300 * 1024);
  });

  it("recusa arquivo que não é imagem e pedido de quem não é Administrador", async () => {
    const r = await enviarFoto("ALM000402", Buffer.from("isto não é uma foto"), "image/jpeg");
    expect(r.status).toBe(400);
    expect((await r.json()).erro).toMatch(/imagem/);
    expect((await enviarFoto("ALM000402", await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).png().toBuffer(), "image/png", "u-operador")).status).toBe(403);
  });

  it("troca a principal, remove (apagando o arquivo) e limita a 8 fotos", async () => {
    const pequena = () => sharp({ create: { width: 40, height: 30, channels: 3, background: "#09c" } }).png().toBuffer();
    const segunda = await (await enviarFoto("ALM000402", await pequena())).json();

    expect((await pedir("POST", `/itens/ALM000402/fotos/${segunda.id}/principal`)).status).toBe(204);
    let ficha = await (await pedir("GET", "/itens/ALM000402")).json();
    expect(ficha.item.fotos[0].id).toBe(segunda.id);

    const arquivo = path.join(PASTA_UPLOADS, segunda.url.replace("/api/fotos/", ""));
    expect(fs.existsSync(arquivo)).toBe(true);
    expect((await pedir("DELETE", `/itens/ALM000402/fotos/${segunda.id}`)).status).toBe(204);
    expect(fs.existsSync(arquivo)).toBe(false);
    ficha = await (await pedir("GET", "/itens/ALM000402")).json();
    expect(ficha.item.fotos).toHaveLength(1);

    // Foto de outro item ou inexistente: 404.
    expect((await pedir("DELETE", `/itens/ALM000401/fotos/${ficha.item.fotos[0].id}`)).status).toBe(404);

    for (let i = 0; i < 7; i++) expect((await enviarFoto("ALM000402", await pequena())).status).toBe(201);
    const r = await enviarFoto("ALM000402", await pequena());
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toMatch(/até 8 fotos/);
  });
});
