import { Router } from "express";
import { z } from "zod";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaNovaMovimentacao } from "../regras/movimentacao.js";
import { registrarMovimentacao } from "../servicos/movimentacoes.js";
import { sugerirEstacoes } from "../servicos/estacoes.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasMovimentacoes = Router();

// Entrada, saída ou inventário (Operador). Usuário e data/hora são definidos aqui, nunca pelo cliente.
rotasMovimentacoes.post("/movimentacoes", exigirPerfil("OPERADOR"), async (req, res) => {
  const dados = esquemaNovaMovimentacao.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);

  const r = await registrarMovimentacao(dados.data, req.usuario!.id);
  switch (r.tipo) {
    case "item-nao-encontrado":
      res.status(404).json({ erro: `Item ${dados.data.item} não encontrado.` });
      return;
    case "item-mnt":
      res.status(422).json({ erro: "Item MNT é controlado no Oracle: não tem saldo nem movimentação aqui." });
      return;
    case "item-inativo":
      res.status(422).json({ erro: "Item fora de uso: não recebe movimentações." });
      return;
    case "saldo-insuficiente":
      res.status(409).json({
        erro: `Saldo insuficiente: há ${r.saldo} no sistema. Se a peça está na prateleira, faça um inventário antes.`,
        saldo: r.saldo,
      });
      return;
    case "ok": {
      const { tipo: _t, ...corpo } = r;
      res.status(201).json(corpo);
    }
  }
});

const consultaEstacoes = z.object({
  busca: z.string().max(80, { error: "Busca muito longa." }).optional(),
  tipo: z.enum(["SAIDA", "ENTRADA"], { error: "Use SAIDA ou ENTRADA." }).default("SAIDA"),
});

// Autocompletar do campo estação/cliente (saída) ou origem/fornecedor (entrada).
rotasMovimentacoes.get("/estacoes", async (req, res) => {
  const filtros = consultaEstacoes.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  res.json(await sugerirEstacoes(filtros.data.busca?.trim() || undefined, filtros.data.tipo));
});
