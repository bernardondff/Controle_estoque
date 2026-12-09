import { Router } from "express";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaFiltrosOS, esquemaMudarStatus, esquemaNovaOS } from "../regras/ordens.js";
import { abrirOS, consultarOS, fichaOS, mudarStatusOS } from "../servicos/ordens.js";
import { responderErroValidacao } from "./validacao.js";

/*
 * Ordens de serviço (barra lateral de OS).
 * Consulta vê; Operador abre OS e muda o status (é quem retira as peças para ela).
 */
export const rotasOrdens = Router();

const ROTULO_STATUS = { ABERTA: "aberta", EM_ANDAMENTO: "em andamento", CONCLUIDA: "concluída" } as const;

rotasOrdens.get("/os", async (req, res) => {
  const filtros = esquemaFiltrosOS.safeParse(req.query);
  if (!filtros.success) return responderErroValidacao(res, filtros.error);
  res.json(await consultarOS(filtros.data));
});

rotasOrdens.get("/os/:numero", async (req, res) => {
  const ficha = await fichaOS(String(req.params.numero));
  if (!ficha) {
    res.status(404).json({ erro: `OS ${req.params.numero} não encontrada.` });
    return;
  }
  res.json(ficha);
});

rotasOrdens.post("/os", exigirPerfil("OPERADOR"), async (req, res) => {
  const dados = esquemaNovaOS.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await abrirOS(dados.data, req.usuario!.id);
  if (r.tipo === "duplicada") {
    res.status(409).json({ erro: `Já existe a ${dados.data.numero}.`, campos: { numero: "Este nº de OS já está cadastrado." } });
    return;
  }
  res.status(201).json(r.os);
});

rotasOrdens.patch("/os/:numero", exigirPerfil("OPERADOR"), async (req, res) => {
  const dados = esquemaMudarStatus.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await mudarStatusOS(String(req.params.numero), dados.data.status);
  switch (r.tipo) {
    case "nao-encontrada":
      res.status(404).json({ erro: `OS ${req.params.numero} não encontrada.` });
      return;
    case "transicao-invalida":
      res.status(422).json({
        erro: `A OS está ${ROTULO_STATUS[r.atual]}: não pode passar para ${ROTULO_STATUS[dados.data.status]}.`,
      });
      return;
    case "ok":
      res.json(r.os);
  }
});
