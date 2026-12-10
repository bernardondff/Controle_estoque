import { Router, type Response } from "express";
import { z } from "zod";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaNovaMovimentacao } from "../regras/movimentacao.js";
import { esquemaEstorno } from "../regras/estorno.js";
import { esquemaRejeicao } from "../regras/aprovacao.js";
import {
  aprovarMovimentacao,
  estornarMovimentacao,
  filaDeAprovacao,
  registrarMovimentacao,
  rejeitarMovimentacao,
} from "../servicos/movimentacoes.js";
import { sugerirEstacoes } from "../servicos/estacoes.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasMovimentacoes = Router();

const MSG_MNT = "Item MNT é controlado no Oracle: não tem saldo nem movimentação aqui.";

function semTipo<T extends { tipo: string }>(r: T) {
  const { tipo: _t, ...corpo } = r;
  return corpo;
}

/** 409 de saldo: cita o disponível e o reservado (RN01 + RN12). */
function responderInsuficiente(res: Response, r: { saldo: number; reservado: number; disponivel: number }, inicio: string) {
  const reserva = r.reservado > 0 ? ` (saldo ${r.saldo}, ${r.reservado} reservado${r.reservado === 1 ? "" : "s"} em pedidos aguardando aprovação)` : "";
  res.status(409).json({
    erro: `${inicio}: há ${r.disponivel} disponíve${r.disponivel === 1 ? "l" : "is"} neste almoxarifado${reserva}. Se a peça está na prateleira, faça um inventário antes.`,
    saldo: r.saldo,
    reservado: r.reservado,
    disponivel: r.disponivel,
  });
}

// Entrada, saída, transferência ou inventário (Operador). Usuário e data/hora são definidos aqui, nunca pelo cliente.
rotasMovimentacoes.post("/movimentacoes", exigirPerfil("OPERADOR"), async (req, res) => {
  const dados = esquemaNovaMovimentacao.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);

  const r = await registrarMovimentacao(dados.data, req.usuario!);
  switch (r.tipo) {
    case "item-nao-encontrado":
      res.status(404).json({ erro: `Item ${dados.data.item} não encontrado.` });
      return;
    case "item-mnt":
      res.status(422).json({ erro: MSG_MNT });
      return;
    case "item-inativo":
      res.status(422).json({ erro: "Item fora de uso: não recebe movimentações." });
      return;
    case "almoxarifado-invalido":
      res.status(400).json({ erro: r.mensagem, campos: { [r.campo]: r.mensagem } });
      return;
    case "saldo-insuficiente":
      responderInsuficiente(res, r, "Quantidade maior que o disponível");
      return;
    case "ok":
      res.status(201).json(semTipo(r));
  }
});

// Fila de pedidos aguardando aprovação (todos veem; só o Administrador decide).
rotasMovimentacoes.get("/aprovacoes/pendentes", async (_req, res) => {
  res.json(await filaDeAprovacao());
});

const PEDIDO_NAO_ENCONTRADO = { erro: "Pedido não encontrado." };
const NAO_PENDENTE = { erro: "Esta movimentação não precisa de aprovação." };
const JA_DECIDIDA = { erro: "Este pedido já foi decidido por outro administrador. Atualize a tela." };

// RN14: aprova, conferindo de novo o disponível.
rotasMovimentacoes.post("/movimentacoes/:id/aprovar", exigirPerfil("ADMIN"), async (req, res) => {
  const r = await aprovarMovimentacao(String(req.params.id), req.usuario!.id);
  switch (r.tipo) {
    case "nao-encontrada":
      res.status(404).json(PEDIDO_NAO_ENCONTRADO);
      return;
    case "nao-pendente":
      res.status(422).json(NAO_PENDENTE);
      return;
    case "ja-decidida":
      res.status(409).json(JA_DECIDIDA);
      return;
    case "item-inativo":
      res.status(422).json({ erro: "Item fora de uso: volte a usar o item no cadastro ou rejeite o pedido." });
      return;
    case "disponivel-insuficiente":
      responderInsuficiente(res, r, "Não dá para aprovar: o pedido passa do disponível");
      return;
    case "ok":
      res.json(semTipo(r));
  }
});

// RF19: rejeita com motivo obrigatório.
rotasMovimentacoes.post("/movimentacoes/:id/rejeitar", exigirPerfil("ADMIN"), async (req, res) => {
  const dados = esquemaRejeicao.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await rejeitarMovimentacao(String(req.params.id), dados.data.motivo, req.usuario!.id);
  switch (r.tipo) {
    case "nao-encontrada":
      res.status(404).json(PEDIDO_NAO_ENCONTRADO);
      return;
    case "nao-pendente":
      res.status(422).json(NAO_PENDENTE);
      return;
    case "ja-decidida":
      res.status(409).json(JA_DECIDIDA);
      return;
    case "ok":
      res.json({ movimentacao: r.movimentacao });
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
    case "nao-vale":
      res.status(422).json({ erro: "Este pedido não alterou o saldo (aguardando aprovação ou rejeitado): não há o que estornar." });
      return;
    case "ja-estornado":
      res.status(409).json({ erro: "Este lançamento já foi estornado." });
      return;
    case "sem-diferenca":
      res.status(422).json({ erro: "Este inventário não mudou o saldo: não há o que estornar." });
      return;
    case "item-mnt":
      res.status(422).json({ erro: MSG_MNT });
      return;
    case "item-inativo":
      res.status(422).json({ erro: "Item fora de uso: volte a usar o item no cadastro para estornar." });
      return;
    case "saldo-insuficiente":
      res.status(409).json({
        erro: `O estorno deixaria o saldo negativo em ${r.almoxarifado}: há ${r.saldo} no sistema. Confira a prateleira e faça um inventário.`,
        saldo: r.saldo,
      });
      return;
    case "ok":
      res.status(201).json(semTipo(r));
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
