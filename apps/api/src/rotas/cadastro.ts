import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaEdicaoItem, esquemaNovoItem, MAXIMO_FOTOS } from "../regras/cadastro.js";
import {
  cadastrarItem,
  definirFotoPrincipal,
  editarItem,
  enviarFoto,
  excluirFoto,
  itensParecidos,
  listarCadastro,
  proximoCodigo,
} from "../servicos/cadastro.js";
import { fichaDoItem } from "../servicos/ficha.js";
import { ENVIO_MAXIMO, ImagemInvalida } from "../servicos/imagens.js";
import { responderErroValidacao } from "./validacao.js";

// Cadastro de itens e fotos: só Administrador (RN08). O código ALM é sempre gerado aqui (RN04).
export const rotasCadastro = Router();
const admin = exigirPerfil("ADMIN");

const codigoDa = (req: Request) => String(req.params.codigo).trim().toUpperCase();

rotasCadastro.get("/cadastro/itens", admin, async (_req, res) => {
  res.json(await listarCadastro());
});

rotasCadastro.get("/cadastro/proximo-codigo", admin, async (_req, res) => {
  res.json({ codigo: await proximoCodigo() });
});

const consultaParecidos = z.object({
  nome: z.string().max(120, { error: "Nome muito longo." }).default(""),
  exceto: z.string().max(20).optional(),
});

rotasCadastro.get("/cadastro/parecidos", admin, async (req, res) => {
  const q = consultaParecidos.safeParse(req.query);
  if (!q.success) return responderErroValidacao(res, q.error);
  res.json(await itensParecidos(q.data.nome, q.data.exceto?.toUpperCase()));
});

rotasCadastro.post("/itens", admin, async (req, res) => {
  const dados = esquemaNovoItem.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const codigo = await cadastrarItem(dados.data);
  res.status(201).json(await fichaDoItem(codigo));
});

rotasCadastro.patch("/itens/:codigo", admin, async (req, res) => {
  const dados = esquemaEdicaoItem.safeParse(req.body ?? {});
  if (!dados.success) return responderErroValidacao(res, dados.error);
  const codigo = codigoDa(req);
  const r = await editarItem(codigo, dados.data);
  switch (r.tipo) {
    case "nao-encontrado":
      res.status(404).json({ erro: `Item ${codigo} não encontrado.` });
      return;
    case "categoria-travada":
      res.status(409).json({
        erro: `A categoria não pode mudar: o item já tem ${r.movimentacoes} ${r.movimentacoes === 1 ? "movimentação" : "movimentações"}.`,
        campos: { categoria: "A categoria não muda depois que o item tem movimentações." },
      });
      return;
    case "niveis-invalidos":
      res.status(400).json({ erro: r.mensagem, campos: { [r.campo]: r.mensagem } });
      return;
    case "ok":
      res.json(await fichaDoItem(codigo));
  }
});

/* ---------------- Fotos ---------------- */

const receberFoto = multer({ storage: multer.memoryStorage(), limits: { fileSize: ENVIO_MAXIMO, files: 1 } }).single("foto");

// Erros do multer (arquivo grande demais, campo errado) viram mensagens em português.
function comUpload(req: Request, res: Response, next: NextFunction) {
  receberFoto(req, res, (erro: unknown) => {
    if (!erro) return next();
    const codigo = (erro as { code?: string }).code;
    if (codigo === "LIMIT_FILE_SIZE") {
      res.status(413).json({ erro: `Foto grande demais: o limite é ${ENVIO_MAXIMO / 1024 / 1024} MB por arquivo.` });
    } else {
      res.status(400).json({ erro: "Envie uma foto por vez, no campo \"foto\"." });
    }
  });
}

rotasCadastro.post("/itens/:codigo/fotos", admin, comUpload, async (req, res) => {
  if (!req.file) {
    res.status(400).json({ erro: "Nenhuma foto recebida." });
    return;
  }
  const codigo = codigoDa(req);
  try {
    const r = await enviarFoto(codigo, req.file.buffer);
    if (r.tipo === "nao-encontrado") res.status(404).json({ erro: `Item ${codigo} não encontrado.` });
    else if (r.tipo === "limite") res.status(409).json({ erro: `Cada item pode ter até ${MAXIMO_FOTOS} fotos. Remova uma antes de enviar outra.` });
    else res.status(201).json(r.foto);
  } catch (e) {
    if (!(e instanceof ImagemInvalida)) throw e;
    res.status(400).json({ erro: "O arquivo não é uma imagem que o sistema consiga abrir. Use foto em JPEG, PNG ou WebP." });
  }
});

const idFoto = (req: Request) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

rotasCadastro.delete("/itens/:codigo/fotos/:id", admin, async (req, res) => {
  const id = idFoto(req);
  if (id === null || !(await excluirFoto(codigoDa(req), id))) {
    res.status(404).json({ erro: "Foto não encontrada neste item." });
    return;
  }
  res.status(204).end();
});

rotasCadastro.post("/itens/:codigo/fotos/:id/principal", admin, async (req, res) => {
  const id = idFoto(req);
  if (id === null || !(await definirFotoPrincipal(codigoDa(req), id))) {
    res.status(404).json({ erro: "Foto não encontrada neste item." });
    return;
  }
  res.status(204).end();
});
