import { Router, type Response } from "express";
import { esquemaFiltrosHistorico, hojeEmSaoPaulo } from "../regras/historico.js";
import { usuariosComMovimentacoes } from "../repositorios/movimentacoes.js";
import { consultarHistorico, csvMovimentacoes, csvSaldo } from "../servicos/historico.js";
import { responderErroValidacao } from "./validacao.js";

// Consulta e exportação: qualquer perfil autenticado (Consulta pode ver e exportar, CLAUDE.md §3).
export const rotasHistorico = Router();

rotasHistorico.get("/movimentacoes", async (req, res) => {
  const filtros = esquemaFiltrosHistorico.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  res.json(await consultarHistorico(filtros.data));
});

// Opções do filtro "Usuário": só quem já movimentou (nome e id, nada mais — LGPD).
rotasHistorico.get("/movimentacoes/usuarios", async (_req, res) => {
  res.json(await usuariosComMovimentacoes());
});

function enviarCsv(res: Response, nome: string, csv: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${nome}-${hojeEmSaoPaulo()}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  res.send(csv);
}

rotasHistorico.get("/exportar/movimentacoes.csv", async (req, res) => {
  const filtros = esquemaFiltrosHistorico.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  const { csv, truncado } = await csvMovimentacoes(filtros.data);
  if (truncado) res.setHeader("X-Exportacao-Truncada", "1");
  enviarCsv(res, "movimentacoes", csv);
});

rotasHistorico.get("/exportar/saldo.csv", async (_req, res) => {
  enviarCsv(res, "saldo", await csvSaldo());
});
