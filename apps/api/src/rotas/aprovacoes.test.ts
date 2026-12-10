import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../app.js";
import { prisma } from "../repositorios/prisma.js";
import { criarUsuariosTeste } from "../../test/usuarios-teste.js";

/*
 * Critérios de aceite da atualização Storeroom (10/12/2026): aprovação, reserva,
 * transferência, inventário por almoxarifado, níveis e sugestão de compra.
 */

let servidor: Server;
let base: string;

beforeAll(async () => {
  await criarUsuariosTeste();
  await prisma.item.createMany({
    data: [
      { codigo: "ALM000501", numero: 501, nome: "SENSOR COM APROVAÇÃO", categoria: "EST", exigeAprovacao: true },
      { codigo: "ALM000502", numero: 502, nome: "TRANSFERE", categoria: "EST" },
      { codigo: "ALM000503", numero: 503, nome: "INVENTARIA", categoria: "EST" },
      { codigo: "ALM000504", numero: 504, nome: "NIVEIS", categoria: "EST", estoqueMinimo: 2, pontoReposicao: 5, estoqueMaximo: 10 },
      { codigo: "ALM000505", numero: 505, nome: "CORRIDA", categoria: "EST", exigeAprovacao: true },
      { codigo: "ALM000506", numero: 506, nome: "NUNCA MOVIMENTADO", categoria: "EST" },
    ],
  });
  servidor = app.listen(0);
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/api`;
});

afterAll(() => new Promise<void>((r) => servidor.close(() => r())));

async function pedir(metodo: string, caminho: string, usuario: string, corpo?: unknown) {
  const r = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: { "Content-Type": "application/json", "X-Usuario-Teste": usuario },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  return { status: r.status, corpo: r.headers.get("content-type")?.includes("json") ? await r.json() : await r.text() };
}

const lancar = (corpo: Record<string, unknown>, usuario = "u-operador") =>
  pedir("POST", "/movimentacoes", usuario, { almoxarifado: "central", ...corpo });
const saida = (item: string, quantidade: number, usuario = "u-operador") =>
  lancar({ item, tipo: "SAIDA", quantidade, estacao: "ERP-123", os: "OS-1", motivo: "Manutenção corretiva" }, usuario);
const entrada = (item: string, quantidade: number, almoxarifado = "central") =>
  lancar({ item, tipo: "ENTRADA", quantidade, almoxarifado, motivo: "Compra / recebimento" }, "u-admin");
const ficha = async (codigo: string) => (await pedir("GET", `/itens/${codigo}`, "u-consulta")).corpo.item;
const local = (item: { saldosPorAlmoxarifado: { almoxarifadoId: string; saldo: number; reservado: number; disponivel: number }[] }, id: string) =>
  item.saldosPorAlmoxarifado.find((l) => l.almoxarifadoId === id);
const fila = async () => (await pedir("GET", "/aprovacoes/pendentes", "u-consulta")).corpo as { id: string }[];
const indicadores = async () => (await pedir("GET", "/indicadores", "u-consulta")).corpo;

describe("aprovação de saída (RN11–RN14)", () => {
  let idPedido: string;

  it("Operador faz saída de item com aprovação: saldo não muda, disponível cai, pedido na fila e contador sobe", async () => {
    await entrada("ALM000501", 4);
    const antes = (await indicadores()).aguardandoAprovacao;

    const r = await saida("ALM000501", 4);
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ pendente: true, saldo: 4, saldoAlmoxarifado: 4, disponivel: 0 });
    expect(r.corpo.alerta).toBeUndefined();
    expect(r.corpo.movimentacao.situacao).toBe("pendente");
    idPedido = r.corpo.movimentacao.id;

    const it = await ficha("ALM000501");
    expect(it.saldoTotal).toBe(4);
    expect(local(it, "central")).toMatchObject({ saldo: 4, reservado: 4, disponivel: 0 });
    expect((await fila()).map((p) => p.id)).toContain(idPedido);
    expect((await indicadores()).aguardandoAprovacao).toBe(antes + 1);
  });

  it("com o disponível todo reservado, uma segunda saída no mesmo almoxarifado é recusada (409 com disponível e reservado)", async () => {
    const r = await saida("ALM000501", 1, "u-admin"); // nem o Administrador passa do disponível
    expect(r.status).toBe(409);
    expect(r.corpo).toMatchObject({ saldo: 4, reservado: 4, disponivel: 0 });
    expect(r.corpo.erro).toMatch(/reservado/);
  });

  it("só o Administrador decide (403 para Operador e Consulta)", async () => {
    expect((await pedir("POST", `/movimentacoes/${idPedido}/aprovar`, "u-operador")).status).toBe(403);
    expect((await pedir("POST", `/movimentacoes/${idPedido}/rejeitar`, "u-consulta", { motivo: "Não" })).status).toBe(403);
  });

  it("pedido pendente não pode ser estornado", async () => {
    expect((await pedir("POST", `/movimentacoes/${idPedido}/estorno`, "u-admin", { motivo: "Engano" })).status).toBe(422);
  });

  it("o Administrador aprova: o saldo cai, o pedido sai da fila e o histórico mostra Aprovada", async () => {
    const r = await pedir("POST", `/movimentacoes/${idPedido}/aprovar`, "u-admin");
    expect(r.status).toBe(200);
    expect(r.corpo).toMatchObject({ pendente: false, saldo: 0, disponivel: 0, situacao: "zerado", alerta: "zerado" });
    expect(r.corpo.movimentacao).toMatchObject({
      situacao: "aprovada", saldoAnterior: 4, saldoPosterior: 0, aprovacao: { aprovada: true, usuario: { id: "u-admin" } },
    });
    expect((await ficha("ALM000501")).saldoTotal).toBe(0);
    expect((await fila()).map((p) => p.id)).not.toContain(idPedido);
    // Decidir de novo: 409
    expect((await pedir("POST", `/movimentacoes/${idPedido}/aprovar`, "u-admin")).status).toBe(409);

    const h = await pedir("GET", "/movimentacoes?item=ALM000501&situacao=aprovada", "u-consulta");
    expect(h.corpo.movimentacoes.map((m: { id: string }) => m.id)).toEqual([idPedido]);
  });

  it("rejeitar sem motivo é bloqueado; com motivo, aparece como Rejeitada e a reserva some", async () => {
    await entrada("ALM000501", 3);
    const pedido = (await saida("ALM000501", 2)).corpo.movimentacao.id;
    expect(local(await ficha("ALM000501"), "central")).toMatchObject({ reservado: 2, disponivel: 1 });

    const semMotivo = await pedir("POST", `/movimentacoes/${pedido}/rejeitar`, "u-admin", {});
    expect(semMotivo.status).toBe(400);
    expect(semMotivo.corpo.campos.motivo).toBeTruthy();

    const r = await pedir("POST", `/movimentacoes/${pedido}/rejeitar`, "u-admin", { motivo: "OS não existe" });
    expect(r.status).toBe(200);
    expect(r.corpo.movimentacao).toMatchObject({ situacao: "rejeitada", aprovacao: { aprovada: false, motivoRejeicao: "OS não existe" } });

    const it = await ficha("ALM000501");
    expect(it.saldoTotal).toBe(3);
    expect(local(it, "central")).toMatchObject({ saldo: 3, reservado: 0, disponivel: 3 });
    const h = await pedir("GET", "/movimentacoes?item=ALM000501&situacao=rejeitada", "u-consulta");
    expect(h.corpo.movimentacoes).toHaveLength(1);
    // Rejeitado não se aprova depois, nem se estorna.
    expect((await pedir("POST", `/movimentacoes/${pedido}/aprovar`, "u-admin")).status).toBe(409);
    expect((await pedir("POST", `/movimentacoes/${pedido}/estorno`, "u-admin", { motivo: "x x" })).status).toBe(422);
  });

  it("RN14: se o saldo caiu depois do pedido, a aprovação é impedida", async () => {
    const pedido = (await saida("ALM000501", 3)).corpo.movimentacao.id; // reserva os 3
    await lancar({ item: "ALM000501", tipo: "INVENTARIO", quantidade: 1 }, "u-admin"); // contagem achou só 1
    const r = await pedir("POST", `/movimentacoes/${pedido}/aprovar`, "u-admin");
    expect(r.status).toBe(409);
    expect(r.corpo).toMatchObject({ saldo: 1 });
    expect((await ficha("ALM000501")).saldoTotal).toBe(1);
    await pedir("POST", `/movimentacoes/${pedido}/rejeitar`, "u-admin", { motivo: "Sem peça" });
  });

  it("duas aprovações simultâneas do mesmo pedido: só uma passa", async () => {
    await entrada("ALM000505", 5);
    const pedido = (await saida("ALM000505", 2)).corpo.movimentacao.id;
    const rs = await Promise.all([1, 2, 3].map(() => pedir("POST", `/movimentacoes/${pedido}/aprovar`, "u-admin")));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await ficha("ALM000505")).saldoTotal).toBe(3);
  });

  it("movimentação do Administrador nunca fica pendente", async () => {
    const r = await saida("ALM000505", 1, "u-admin");
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ pendente: false, saldo: 2 });
  });
});

describe("transferência entre almoxarifados (RN15)", () => {
  it("cria o almoxarifado de destino (Admin) e recusa nome repetido", async () => {
    const r = await pedir("POST", "/almoxarifados", "u-admin", { nome: "Veículo — Equipe Norte" });
    expect(r.status).toBe(201);
    expect(r.corpo).toEqual({ id: "veiculo-equipe-norte", nome: "Veículo — Equipe Norte", ativo: true });
    expect((await pedir("POST", "/almoxarifados", "u-admin", { nome: "veiculo equipe norte" })).status).toBe(409);
    expect((await pedir("POST", "/almoxarifados", "u-operador", { nome: "Outro" })).status).toBe(403);
  });

  it("3 un. do central para o veículo: total igual, saldos por local mudam", async () => {
    await entrada("ALM000502", 10);
    const r = await lancar({ item: "ALM000502", tipo: "TRANSFERENCIA", quantidade: 3, destino: "veiculo-equipe-norte", motivo: "Abastecer veículo / equipe" });
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ pendente: false, saldo: 10, saldoAlmoxarifado: 7 });
    expect(r.corpo.movimentacao).toMatchObject({
      tipo: "TRANSFERENCIA", almoxarifado: { id: "central" }, almoxarifadoDestino: { id: "veiculo-equipe-norte" }, estacao: null, os: null,
    });

    const it = await ficha("ALM000502");
    expect(it.saldoTotal).toBe(10);
    expect(local(it, "central")?.saldo).toBe(7);
    expect(local(it, "veiculo-equipe-norte")?.saldo).toBe(3);

    // Lista com filtro de almoxarifado: o número grande é o saldo daquele local.
    const lista = (await pedir("GET", "/itens?categoria=EST&almoxarifado=veiculo-equipe-norte", "u-consulta")).corpo;
    expect(lista.find((i: { codigo: string }) => i.codigo === "ALM000502")).toMatchObject({ saldo: 3, saldoTotal: 10 });
  });

  it("origem = destino → 400; transferência acima do disponível → 409", async () => {
    const igual = await lancar({ item: "ALM000502", tipo: "TRANSFERENCIA", quantidade: 1, destino: "central", motivo: "Reorganização" });
    expect(igual.status).toBe(400);
    expect(igual.corpo.campos.destino).toMatch(/diferente/);
    const demais = await lancar({ item: "ALM000502", tipo: "TRANSFERENCIA", quantidade: 4, almoxarifado: "veiculo-equipe-norte", destino: "central", motivo: "Devolução ao central" });
    expect(demais.status).toBe(409);
  });

  it("estorno da transferência devolve ao central", async () => {
    const id = (await lancar({ item: "ALM000502", tipo: "TRANSFERENCIA", quantidade: 2, destino: "veiculo-equipe-norte", motivo: "Reorganização" })).corpo.movimentacao.id;
    const r = await pedir("POST", `/movimentacoes/${id}/estorno`, "u-admin", { motivo: "Veículo errado" });
    expect(r.status).toBe(201);
    const it = await ficha("ALM000502");
    expect(local(it, "central")?.saldo).toBe(7);
    expect(local(it, "veiculo-equipe-norte")?.saldo).toBe(3);
  });

  it("histórico filtra por almoxarifado (origem ou destino)", async () => {
    const h = await pedir("GET", "/movimentacoes?item=ALM000502&almoxarifado=veiculo-equipe-norte", "u-consulta");
    expect(h.corpo.movimentacoes.every((m: { tipo: string }) => m.tipo === "TRANSFERENCIA" || m.tipo === "ESTORNO")).toBe(true);
    expect(h.corpo.total).toBe(3);
  });

  it("almoxarifado com saldo não é desativado; vazio, é, e deixa de receber movimentações", async () => {
    const r = await pedir("PATCH", "/almoxarifados/veiculo-equipe-norte", "u-admin", { ativo: false });
    expect(r.status).toBe(409);
    expect(r.corpo.erro).toMatch(/3 un/);

    await pedir("POST", "/almoxarifados", "u-admin", { nome: "Base Sul" });
    expect((await pedir("PATCH", "/almoxarifados/base-sul", "u-admin", { ativo: false })).status).toBe(200);
    const bloqueada = await entrada("ALM000502", 1, "base-sul");
    expect(bloqueada.status).toBe(400);
    expect(bloqueada.corpo.campos.almoxarifado).toMatch(/desativado/);

    const lista = (await pedir("GET", "/almoxarifados", "u-consulta")).corpo;
    expect(lista.find((a: { id: string }) => a.id === "veiculo-equipe-norte")).toMatchObject({ unidades: 3, ativo: true });
  });
});

describe("inventário por almoxarifado (RN11, RN16)", () => {
  it("inventário do Operador fica pendente; aprovado, substitui só o saldo daquele almoxarifado", async () => {
    await entrada("ALM000503", 5);
    await entrada("ALM000503", 4, "veiculo-equipe-norte");

    const r = await lancar({ item: "ALM000503", tipo: "INVENTARIO", quantidade: 1, almoxarifado: "veiculo-equipe-norte" });
    expect(r.status).toBe(201);
    expect(r.corpo).toMatchObject({ pendente: true, saldo: 9 });
    // Inventário pendente não reserva nada.
    expect(local(await ficha("ALM000503"), "veiculo-equipe-norte")).toMatchObject({ saldo: 4, reservado: 0 });

    const a = await pedir("POST", `/movimentacoes/${r.corpo.movimentacao.id}/aprovar`, "u-admin");
    expect(a.status).toBe(200);
    expect(a.corpo).toMatchObject({ saldo: 6, saldoAlmoxarifado: 1 });
    expect(a.corpo.movimentacao).toMatchObject({ saldoAnterior: 4, saldoPosterior: 1 });
    const it = await ficha("ALM000503");
    expect(local(it, "central")?.saldo).toBe(5);
    expect(local(it, "veiculo-equipe-norte")?.saldo).toBe(1);
  });
});

describe("níveis, situação e relatórios (RN07, RN17, RN18)", () => {
  it("mín 2, repor 5, máx 10 e saldo 4: Repor na lista e 6 un. na sugestão de compra", async () => {
    await entrada("ALM000504", 6);
    await saida("ALM000504", 2);
    const it = await ficha("ALM000504");
    expect(it).toMatchObject({ saldoTotal: 4, situacao: "repor", estoqueMinimo: 2, pontoReposicao: 5, estoqueMaximo: 10 });

    const filtro = (await pedir("GET", "/itens?categoria=EST&situacao=atencao", "u-consulta")).corpo;
    expect(filtro.map((i: { codigo: string }) => i.codigo)).toContain("ALM000504");

    const sug = (await pedir("GET", "/relatorios/sugestao-compra", "u-consulta")).corpo;
    expect(sug.find((l: { codigo: string }) => l.codigo === "ALM000504")).toMatchObject({ saldo: 4, comprar: 6, saidas90: 2, situacao: "repor" });
    // Sem máximo definido: comprar null ("defina o máximo").
    expect(sug.find((l: { codigo: string }) => l.codigo === "ALM000506")).toMatchObject({ situacao: "zerado", comprar: null });
    // Item em situação ok não entra.
    expect(sug.find((l: { codigo: string }) => l.codigo === "ALM000505")).toBeUndefined();

    expect((await indicadores()).noPontoReposicao).toBeGreaterThanOrEqual(1);
  });

  it("o cadastro recusa mínimo 5 com ponto de reposição 3 (criação e edição)", async () => {
    const novo = await pedir("POST", "/itens", "u-admin", { nome: "Níveis errados", categoria: "EST", estoqueMinimo: 5, pontoReposicao: 3 });
    expect(novo.status).toBe(400);
    expect(novo.corpo.campos.pontoReposicao).toMatch(/menor que o mínimo/);

    // Edição: compara com o que já está gravado (repor 5) → mínimo 6 é recusado.
    const edicao = await pedir("PATCH", "/itens/ALM000504", "u-admin", { estoqueMinimo: 6 });
    expect(edicao.status).toBe(400);
    expect(edicao.corpo.campos.pontoReposicao).toBeTruthy();

    const ok = await pedir("PATCH", "/itens/ALM000504", "u-admin", { estoqueMaximo: 3, pontoReposicao: 0, exigeAprovacao: true });
    expect(ok.status).toBe(200);
    expect(ok.corpo.item).toMatchObject({ estoqueMaximo: 3, pontoReposicao: 0, exigeAprovacao: true, situacao: "excesso" });
  });

  it("entradas × saídas por mês e consumo por item e por estação", async () => {
    const mensal = (await pedir("GET", "/relatorios/movimento-mensal?meses=6", "u-consulta")).corpo;
    expect(mensal).toHaveLength(6);
    const atual = mensal[5];
    expect(atual.entradas).toBeGreaterThan(0);
    expect(atual.saidas).toBeGreaterThan(0);

    const porItem = (await pedir("GET", "/relatorios/consumo?dias=90&por=item", "u-consulta")).corpo;
    expect(porItem[0]).toMatchObject({ chave: "ALM000501", quantidade: 4, rotulo: "SENSOR COM APROVAÇÃO" });
    // Rejeitadas e pendentes não contam: ALM000501 teve 4 aprovadas e 5 rejeitadas.
    const porEstacao = (await pedir("GET", "/relatorios/consumo?por=estacao", "u-consulta")).corpo;
    expect(porEstacao).toEqual([expect.objectContaining({ rotulo: "ERP-123" })]);

    expect((await pedir("GET", "/relatorios/consumo?por=cidade", "u-consulta")).status).toBe(400);
  });
});
