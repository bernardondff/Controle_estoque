import { Router, type Response } from "express";
import { z } from "zod";
import { exigirPerfil } from "../auth/autenticacao.js";
import { FORMATO_MATRICULA, normalizarMatricula } from "../auth/senha.js";
import { listarUsuarios } from "../repositorios/usuarios.js";
import { editarUsuario, novoUsuario, redefinirSenha, type ResultadoUsuario } from "../servicos/usuarios.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasUsuarios = Router();
rotasUsuarios.use("/usuarios", exigirPerfil("ADMIN"));

const nome = z.string({ error: "Informe o nome." }).trim().min(2, { error: "Informe o nome completo." }).max(80, { error: "Nome muito longo." });
const perfil = z.enum(["CONSULTA", "OPERADOR", "ADMIN"], { error: "Escolha o perfil." });
const matricula = z
  .string({ error: "Informe a matrícula." })
  .transform(normalizarMatricula)
  .refine((m) => m.length > 0, { error: "Informe a matrícula." })
  .refine((m) => FORMATO_MATRICULA.test(m), { error: "Use só letras, números, ponto ou hífen (até 20)." });

function responder(res: Response, r: ResultadoUsuario, sucesso = 200) {
  switch (r.tipo) {
    case "matricula-em-uso":
      res.status(409).json({ erro: "Já existe um usuário com esta matrícula.", campos: { matricula: "Já existe um usuário com esta matrícula." } });
      return;
    case "nao-encontrado":
      res.status(404).json({ erro: "Usuário não encontrado." });
      return;
    case "proprio-usuario":
      res.status(422).json({ erro: r.mensagem });
      return;
    case "ok":
      res.status(sucesso).json({ usuario: r.usuario, ...(r.senhaProvisoria ? { senhaProvisoria: r.senhaProvisoria } : {}) });
  }
}

rotasUsuarios.get("/usuarios", async (_req, res) => {
  res.json(await listarUsuarios());
});

rotasUsuarios.post("/usuarios", async (req, res) => {
  const dados = z.object({ nome, matricula, perfil }).safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  responder(res, await novoUsuario(dados.data.nome, dados.data.matricula, dados.data.perfil), 201);
});

rotasUsuarios.patch("/usuarios/:id", async (req, res) => {
  const dados = z
    .object({ nome: nome.optional(), perfil: perfil.optional(), ativo: z.boolean({ error: "Situação inválida." }).optional() })
    .strict()
    .safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  responder(res, await editarUsuario(req.usuario!.id, String(req.params.id), dados.data));
});

rotasUsuarios.post("/usuarios/:id/redefinir-senha", async (req, res) => {
  responder(res, await redefinirSenha(req.usuario!.id, String(req.params.id)));
});
