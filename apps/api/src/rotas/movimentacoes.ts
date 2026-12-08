import { Router } from "express";
import { z } from "zod";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaNovaMovimentacao } from "../regras/movimentacao.js";
import { esquemaEstorno } from "../regras/estorno.js";
import { estornarMovimentacao, registrarMovimentacao } from "../servicos/movimentacoes.js";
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

// Estorno (Administrador, RN05): lançamento inverso ligado ao original, com motivo.
rotasMovimentacoes.post("/movimentacoes/:id/estorno", exigirPerfil("ADMIN"), async (req, res) => {
  const dados = esquemaEstorno.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);

  const r = await estornarMovimentacao(String(req.params.id), dados.data.motivo, req.usuario!.id);
  switch (r.tipo) {
    case "nao-encontrada":
      res.status(404).json({ erro: "Movimentação não encontrada." });
      return;
    case "e-estorno":
      res.status(422).json({ erro: "Um estorno não pode ser estornado. Se foi um engano, registre o lançamento de novo." });
      return;
    case "ja-estornado":
      res.status(409).json({ erro: "Este lançamento já foi estornado." });
      return;
    case "sem-diferenca":
      res.status(422).json({ erro: "Este inventário não mudou o saldo: não há o que estornar." });
      return;
    case "item-mnt":
      res.status(422).json({ erro: "Item MNT é controlado no Oracle: não tem saldo nem movimentação aqui." });
      return;
    case "item-inativo":
      res.status(422).json({ erro: "Item fora de uso: volte a usar o item no cadastro para estornar." });
      return;
    case "saldo-insuficiente":
      res.status(409).json({
        erro: `O estorno deixaria o saldo negativo: há ${r.saldo} no sistema. Confira a prateleira e faça um inventário.`,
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
