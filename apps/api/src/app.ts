import express, { type ErrorRequestHandler } from "express";
import { autenticar } from "./auth/autenticacao.js";
import { PASTA_UPLOADS } from "./config.js";
import { rotasAuth } from "./rotas/auth.js";
import { rotasUsuarios } from "./rotas/usuarios.js";
import { rotasItens } from "./rotas/itens.js";
import { rotasLeitura } from "./rotas/leitura.js";
import { rotasMovimentacoes } from "./rotas/movimentacoes.js";
import { rotasHistorico } from "./rotas/historico.js";
import { rotasCadastro } from "./rotas/cadastro.js";
import { rotasEtiquetas } from "./rotas/etiquetas.js";
import { rotasOrdens } from "./rotas/ordens.js";
import { rotasAlmoxarifados } from "./rotas/almoxarifados.js";
import { rotasRelatorios } from "./rotas/relatorios.js";

export const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

app.use("/api", autenticar);
// Fotos dos itens (no esboço, pasta local; em produção, bucket).
app.use("/api/fotos", express.static(PASTA_UPLOADS, { maxAge: "1h", fallthrough: false }));
app.use("/api", rotasAuth, rotasUsuarios, rotasCadastro, rotasItens, rotasLeitura, rotasMovimentacoes, rotasHistorico, rotasEtiquetas, rotasOrdens, rotasAlmoxarifados, rotasRelatorios);

app.use("/api", (_req, res) => {
  res.status(404).json({ erro: "Rota não encontrada." });
});

const tratarErro: ErrorRequestHandler = (erro, _req, res, _next) => {
  const status = typeof erro?.status === "number" ? erro.status : 500;
  if (status >= 500) console.error(erro);
  const mensagem =
    status === 404 ? "Arquivo não encontrado."
    : status === 400 || status === 413 ? "Dados enviados em formato inválido."
    : "Erro interno no servidor. Tente de novo em instantes.";
  res.status(status).json({ erro: mensagem });
};
app.use(tratarErro);
