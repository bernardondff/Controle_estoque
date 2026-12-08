import { Router, type Response } from "express";
import { z } from "zod";
import { COOKIE_SESSAO, senhaProvisoriaDa } from "../auth/autenticacao.js";
import { apagarSessao } from "../repositorios/usuarios.js";
import { entrar, trocarSenha } from "../servicos/login.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasAuth = Router();

const OPCOES_COOKIE = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };

function gravarCookie(res: Response, token: string, persistente: boolean, expiraEm: Date) {
  // Sem "manter conectado", o cookie some ao fechar o navegador (e o servidor limita a 12 h).
  res.cookie(COOKIE_SESSAO, token, persistente ? { ...OPCOES_COOKIE, expires: expiraEm } : OPCOES_COOKIE);
}

const corpoEntrar = z.object({
  matricula: z.string({ error: "Informe a matrícula." }).trim().min(1, { error: "Informe a matrícula." }).max(40),
  senha: z.string({ error: "Informe a senha." }).min(1, { error: "Informe a senha." }).max(200),
  manterConectado: z.boolean().default(false),
});

rotasAuth.post("/auth/entrar", async (req, res) => {
  const dados = corpoEntrar.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await entrar(dados.data.matricula, dados.data.senha, dados.data.manterConectado);
  switch (r.tipo) {
    case "incorreto":
      res.status(401).json({ erro: "Matrícula ou senha incorretos. Confira e tente de novo." });
      return;
    case "bloqueado":
      res.status(429).json({
        erro: `Muitas tentativas erradas. Tente de novo em ${r.minutos} min ou peça ao administrador para redefinir a senha.`,
      });
      return;
    case "desativado":
      res.status(403).json({ erro: "Este usuário está desativado. Fale com o administrador do almoxarifado." });
      return;
    case "ok":
      gravarCookie(res, r.token, r.persistente, r.expiraEm);
      res.json({ usuario: r.usuario, precisaTrocarSenha: r.precisaTrocarSenha });
  }
});

rotasAuth.post("/auth/sair", async (req, res) => {
  if (req.tokenSessao) await apagarSessao(req.tokenSessao);
  res.clearCookie(COOKIE_SESSAO, OPCOES_COOKIE);
  res.status(204).end();
});

const corpoTroca = z.object({
  senhaAtual: z.string().max(200).optional(), // dispensada no primeiro acesso (senha provisória)
  novaSenha: z.string({ error: "Informe a senha nova." }).max(200),
});

rotasAuth.post("/auth/trocar-senha", async (req, res) => {
  const dados = corpoTroca.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const r = await trocarSenha(req.usuario!.id, req.tokenSessao ?? "", dados.data.senhaAtual ?? "", dados.data.novaSenha);
  if (r.tipo === "senha-atual-errada") {
    res.status(400).json({ erro: "Senha atual incorreta.", campos: { senhaAtual: "Senha atual incorreta." } });
    return;
  }
  if (r.tipo === "invalida") {
    res.status(400).json({ erro: r.mensagem, campos: { novaSenha: r.mensagem } });
    return;
  }
  res.json({ usuario: req.usuario, precisaTrocarSenha: false });
});

rotasAuth.get("/me", (req, res) => {
  res.json({ usuario: req.usuario, precisaTrocarSenha: senhaProvisoriaDa(req) });
});
