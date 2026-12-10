import { Router } from "express";
import { esquemaConsumo, esquemaMovimentoMensal } from "../regras/relatorios.js";
import { consumo, movimentoPorMes, sugestaoDeCompra } from "../servicos/relatorios.js";
import { responderErroValidacao } from "./validacao.js";

// Relatórios (RF24, RF25): qualquer perfil autenticado.
export const rotasRelatorios = Router();

rotasRelatorios.get("/relatorios/sugestao-compra", async (_req, res) => {
  res.json(await sugestaoDeCompra());
});

rotasRelatorios.get("/relatorios/movimento-mensal", async (req, res) => {
  const q = esquemaMovimentoMensal.safeParse(req.query);
  if (!q.success) return responderErroValidacao(res, q.error);
  res.json(await movimentoPorMes(q.data.meses));
});

rotasRelatorios.get("/relatorios/consumo", async (req, res) => {
  const q = esquemaConsumo.safeParse(req.query);
  if (!q.success) return responderErroValidacao(res, q.error);
  res.json(await consumo(q.data.dias, q.data.por, q.data.limite));
});
