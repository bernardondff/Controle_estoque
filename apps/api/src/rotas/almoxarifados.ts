import { Router } from "express";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaEdicaoAlmoxarifado, esquemaNovoAlmoxarifado } from "../regras/almoxarifados.js";
import { cadastrarAlmoxarifado, editarAlmoxarifado, listarComTotais } from "../servicos/almoxarifados.js";
import { responderErroValidacao } from "./validacao.js";

// Almoxarifados (RF20): todos veem; só o Administrador cria, renomeia e desativa.
export const rotasAlmoxarifados = Router();

rotasAlmoxarifados.get("/almoxarifados", async (_req, res) => {
  res.json(await listarComTotais());
});

rotasAlmoxarifados.post("/almoxarifados", exigirPerfil("ADMIN"), async (req, res) => {
  const dados = esquemaNovoAlmoxarifado.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await cadastrarAlmoxarifado(dados.data.nome);
  if (r.tipo === "duplicado") {
    const msg = `Já existe o almoxarifado "${r.existente.nome}"${r.existente.ativo ? "" : " (desativado — reative em vez de criar outro)"}.`;
    res.status(409).json({ erro: msg, campos: { nome: msg } });
    return;
  }
  res.status(201).json(r.almoxarifado);
});

rotasAlmoxarifados.patch("/almoxarifados/:id", exigirPerfil("ADMIN"), async (req, res) => {
  const dados = esquemaEdicaoAlmoxarifado.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await editarAlmoxarifado(String(req.params.id).toLowerCase(), dados.data);
  switch (r.tipo) {
    case "nao-encontrado":
      res.status(404).json({ erro: "Almoxarifado não encontrado." });
      return;
    case "com-saldo":
      res.status(409).json({ erro: `Não dá para desativar: ainda há ${r.unidades} un. neste almoxarifado. Transfira as peças ou faça o inventário antes.` });
      return;
    case "com-pedidos":
      res.status(409).json({ erro: `Não dá para desativar: há ${r.pedidos} ${r.pedidos === 1 ? "pedido" : "pedidos"} aguardando aprovação envolvendo este almoxarifado.` });
      return;
    case "ok":
      res.json(r.almoxarifado);
  }
});
