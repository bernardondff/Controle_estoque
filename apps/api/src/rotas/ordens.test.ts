import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { prisma } from "../repositorios/prisma.js";
import { criarUsuariosTeste } from "../../test/usuarios-teste.js";
import { compararOS, podeMudarStatus } from "../regras/ordens.js";

let servidor: Server;
let base: string;

beforeAll(async () => {
  await criarUsuariosTeste();
  await prisma.item.create({ data: { codigo: "ALM000401", numero: 401, nome: "SENSOR DE PRESSÃO", categoria: "EST" } });
  await prisma.ordemServico.createMany({
    data: [
      { numero: "OS-2026-0001", titulo: "Troca de sensor", estacao: "ERP-101", motivo: "Manutenção corretiva", prioridade: "NORMAL", abertaEm: new Date("2026-12-01T12:00:00Z") },
      { numero: "OS-2026-0002", titulo: "Rádio sem sinal", estacao: "ERP-202 Joinville", motivo: "Manutenção corretiva", prioridade: "ALTA", abertaEm: new Date("2026-12-05T12:00:00Z") },
      { numero: "OS-2026-0003", titulo: "Preventiva anual", estacao: "ERP-303", motivo: "Manutenção preventiva", status: "CONCLUIDA", abertaEm: new Date("2026-11-20T12:00:00Z"), concluidaEm: new Date("2026-11-25T12:00:00Z") },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

const chamar = (metodo: string, caminho: string, usuario: string, corpo?: unknown) =>
  fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { "X-Usuario-Teste": usuario, "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

describe("regras da OS", () => {
  it("concluída só volta para em andamento", () => {
    expect(podeMudarStatus("CONCLUIDA", "EM_ANDAMENTO")).toBe(true);
    expect(podeMudarStatus("CONCLUIDA", "ABERTA")).toBe(false);
    expect(podeMudarStatus("ABERTA", "CONCLUIDA")).toBe(true);
  });

  it("ordena abertas por prioridade e idade; concluídas no fim", () => {
    const os = (prioridade: "ALTA" | "NORMAL", status: "ABERTA" | "CONCLUIDA", dia: number) =>
      ({ prioridade, status, abertaEm: new Date(2026, 11, dia), concluidaEm: status === "CONCLUIDA" ? new Date(2026, 11, dia + 1) : null });
    const lista = [os("NORMAL", "CONCLUIDA", 1), os("NORMAL", "ABERTA", 2), os("ALTA", "ABERTA", 5), os("NORMAL", "ABERTA", 1)];
    expect(lista.sort(compararOS).map((o) => `${o.prioridade}-${o.abertaEm.getDate()}-${o.status}`)).toEqual([
      "ALTA-5-ABERTA", "NORMAL-1-ABERTA", "NORMAL-2-ABERTA", "NORMAL-1-CONCLUIDA",
    ]);
  });
});

describe("GET /api/os", () => {
  it("Consulta vê a lista ordenada, a contagem por status e as peças retiradas", async () => {
    // Saída para a OS (digitada em minúsculas) e uma estornada, que não conta.
    await prisma.movimentacao.createMany({
      data: [
        { id: "e1", itemCodigo: "ALM000401", tipo: "ENTRADA", quantidade: 10, saldoAnterior: 0, saldoPosterior: 10, usuarioId: "u-operador", almoxarifadoId: "central", motivo: "Compra / recebimento", dataHora: new Date("2026-12-06T10:00:00Z") },
        { id: "s1", itemCodigo: "ALM000401", tipo: "SAIDA", quantidade: 2, saldoAnterior: 10, saldoPosterior: 8, usuarioId: "u-operador", almoxarifadoId: "central", motivo: "Manutenção corretiva", estacao: "ERP-202", os: " os-2026-0002 ", dataHora: new Date("2026-12-06T11:00:00Z") },
        { id: "s2", itemCodigo: "ALM000401", tipo: "SAIDA", quantidade: 3, saldoAnterior: 8, saldoPosterior: 5, usuarioId: "u-operador", almoxarifadoId: "central", motivo: "Manutenção corretiva", estacao: "ERP-202", os: "OS-2026-0002", dataHora: new Date("2026-12-06T12:00:00Z") },
        { id: "x2", itemCodigo: "ALM000401", tipo: "ESTORNO", quantidade: 3, saldoAnterior: 5, saldoPosterior: 8, usuarioId: "u-admin", almoxarifadoId: "central", motivo: "Engano", estacao: "ERP-202", os: "OS-2026-0002", estornoDe: "s2", dataHora: new Date("2026-12-06T13:00:00Z") },
      ],
    });
    const r = await chamar("GET", "/os", "u-consulta");
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(corpo.contagem).toEqual({ ABERTA: 2, EM_ANDAMENTO: 0, CONCLUIDA: 1 });
    expect(corpo.ordens.map((o: { numero: string }) => o.numero)).toEqual(["OS-2026-0002", "OS-2026-0001", "OS-2026-0003"]);
    expect(corpo.ordens[0].pecas).toBe(2);
  });

  it("filtra por status e por busca", async () => {
    const concl = await (await chamar("GET", "/os?status=CONCLUIDA", "u-consulta")).json();
    expect(concl.ordens.map((o: { numero: string }) => o.numero)).toEqual(["OS-2026-0003"]);
    const busca = await (await chamar("GET", "/os?busca=joinville", "u-consulta")).json();
    expect(busca.ordens.map((o: { numero: string }) => o.numero)).toEqual(["OS-2026-0002"]);
  });

  it("ficha mostra as movimentações da OS, com estorno", async () => {
    const r = await chamar("GET", "/os/os-2026-0002", "u-consulta");
    expect(r.status).toBe(200);
    const corpo = await r.json();
    expect(corpo.os).toMatchObject({ numero: "OS-2026-0002", pecas: 2 });
    expect(corpo.movimentacoes.map((m: { id: string }) => m.id)).toEqual(["x2", "s2", "s1"]);
    expect((await chamar("GET", "/os/OS-9999", "u-consulta")).status).toBe(404);
  });
});

describe("POST e PATCH /api/os", () => {
  const nova = { numero: "os-2026-0010", titulo: "Instalar telemetria", estacao: "ERP-404", motivo: "Instalação nova" };

  it("Consulta não abre OS (403)", async () => {
    expect((await chamar("POST", "/os", "u-consulta", nova)).status).toBe(403);
  });

  it("Operador abre OS (nº em maiúsculas) e não duplica", async () => {
    const r = await chamar("POST", "/os", "u-operador", nova);
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ numero: "OS-2026-0010", status: "ABERTA", prioridade: "NORMAL", responsavel: { id: "u-operador" } });
    expect((await chamar("POST", "/os", "u-operador", nova)).status).toBe(409);
  });

  it("valida os campos em português", async () => {
    const r = await chamar("POST", "/os", "u-operador", { numero: "", motivo: "Festa" });
    expect(r.status).toBe(400);
    const { campos } = await r.json();
    expect(campos).toMatchObject({ numero: "Informe o nº da OS.", titulo: expect.any(String), estacao: expect.any(String), motivo: "Escolha o tipo de serviço." });
  });

  it("muda status, grava conclusão e recusa transição inválida", async () => {
    const r = await chamar("PATCH", "/os/OS-2026-0010", "u-operador", { status: "CONCLUIDA" });
    expect(r.status).toBe(200);
    expect((await r.json()).concluidaEm).toBeTruthy();
    expect((await chamar("PATCH", "/os/OS-2026-0010", "u-operador", { status: "ABERTA" })).status).toBe(422);
    const reaberta = await (await chamar("PATCH", "/os/OS-2026-0010", "u-operador", { status: "EM_ANDAMENTO" })).json();
    expect(reaberta).toMatchObject({ status: "EM_ANDAMENTO", concluidaEm: null });
    expect((await chamar("PATCH", "/os/OS-2026-0010", "u-consulta", { status: "CONCLUIDA" })).status).toBe(403);
  });
});
