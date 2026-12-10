import { Router } from "express";
import { z } from "zod";
import { FILTROS_SITUACAO } from "../regras/situacao.js";
import { indicadores, listarItensComSaldo } from "../servicos/estoque.js";
import { fichaDoItem } from "../servicos/ficha.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasItens = Router();

const vazioParaUndefined = (v: unknown) => (v === "" ? undefined : v);

const filtroSituacao = z.preprocess(
  vazioParaUndefined,
  z.enum(FILTROS_SITUACAO, { error: `Use ${FILTROS_SITUACAO.join(", ")}.` }).optional(),
);

const filtroAlmoxarifado = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() || undefined : v),
  z.string().max(60, { error: "Almoxarifado inválido." }).optional(),
);

const consultaItens = z.object({
  busca: z.preprocess(vazioParaUndefined, z.string().max(100, { error: "Busca muito longa." }).optional()),
  categoria: z.preprocess(vazioParaUndefined, z.enum(["EST", "MNT"], { error: "Use EST ou MNT." }).optional()),
  situacao: filtroSituacao,
  almoxarifado: filtroAlmoxarifado,
});

rotasItens.get("/itens", async (req, res) => {
  const filtros = consultaItens.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  res.json(await listarItensComSaldo(filtros.data));
});

// Saldos dos itens de estoque (EST). ?situacao=critico|zerado|repor|excesso|ok|alerta|atencao
rotasItens.get("/saldos", async (req, res) => {
  const filtros = z.object({ situacao: filtroSituacao }).safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  const itens = await listarItensComSaldo({ categoria: "EST", situacao: filtros.data.situacao });
  res.json(
    itens.map(({ codigo, nome, saldoTotal, estoqueMinimo, pontoReposicao, estoqueMaximo, situacao }) => ({
      codigo, nome, saldo: saldoTotal, estoqueMinimo, pontoReposicao, estoqueMaximo, situacao,
    })),
  );
});

// Os 5 indicadores do topo e o contador de aprovações.
rotasItens.get("/indicadores", async (_req, res) => {
  res.json(await indicadores());
});

// Ficha: dados, fotos, saldo por almoxarifado e últimas movimentações.
rotasItens.get("/itens/:codigo", async (req, res) => {
  const codigo = req.params.codigo.trim().toUpperCase();
  const q = z.object({ almoxarifado: filtroAlmoxarifado }).safeParse(req.query);
  if (!q.success) return responderErroValidacao(res, q.error);
  const ficha = await fichaDoItem(codigo, q.data.almoxarifado);
  if (!ficha) {
    res.status(404).json({ erro: `Item ${codigo} não encontrado.` });
    return;
  }
  res.json(ficha);
});
