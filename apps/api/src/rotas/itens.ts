import { Router } from "express";
import { z } from "zod";
import { listarItensComSaldo } from "../servicos/estoque.js";
import { fichaDoItem } from "../servicos/ficha.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasItens = Router();

const vazioParaUndefined = (v: unknown) => (v === "" ? undefined : v);

const filtroSituacao = z.preprocess(
  vazioParaUndefined,
  z.enum(["ok", "critico", "zerado", "alerta"], { error: "Use ok, critico, zerado ou alerta." }).optional(),
);

const consultaItens = z.object({
  busca: z.preprocess(vazioParaUndefined, z.string().max(100, { error: "Busca muito longa." }).optional()),
  categoria: z.preprocess(vazioParaUndefined, z.enum(["EST", "MNT"], { error: "Use EST ou MNT." }).optional()),
  situacao: filtroSituacao,
});

rotasItens.get("/itens", async (req, res) => {
  const filtros = consultaItens.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  res.json(await listarItensComSaldo(filtros.data));
});

// Saldos dos itens de estoque (EST). ?situacao=critico|zerado|alerta|ok
rotasItens.get("/saldos", async (req, res) => {
  const filtros = z.object({ situacao: filtroSituacao }).safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  const itens = await listarItensComSaldo({ categoria: "EST", situacao: filtros.data.situacao });
  res.json(
    itens.map(({ codigo, nome, saldo, estoqueMinimo, situacao }) => ({ codigo, nome, saldo, estoqueMinimo, situacao })),
  );
});

// Ficha: dados, fotos, saldo e últimas movimentações.
rotasItens.get("/itens/:codigo", async (req, res) => {
  const codigo = req.params.codigo.trim().toUpperCase();
  const ficha = await fichaDoItem(codigo);
  if (!ficha) {
    res.status(404).json({ erro: `Item ${codigo} não encontrado.` });
    return;
  }
  res.json(ficha);
});
