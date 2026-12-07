import express, { type ErrorRequestHandler } from "express";
import { autenticar } from "./auth/autenticacao.js";
import { PASTA_UPLOADS } from "./config.js";
import { rotasMe } from "./rotas/me.js";
import { rotasItens } from "./rotas/itens.js";
import { rotasLeitura } from "./rotas/leitura.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json());

app.use("/api", autenticar);
// Fotos dos itens (no esboço, pasta local; em produção, bucket).
app.use("/api/fotos", express.static(PASTA_UPLOADS, { maxAge: "1h", fallthrough: false }));
app.use("/api", rotasMe, rotasItens, rotasLeitura);

app.use("/api", (_req, res) => {
  res.status(404).json({ erro: "Rota não encontrada." });
});

const tratarErro: ErrorRequestHandler = (erro, _req, res, _next) => {
  const status = typeof erro?.status === "number" ? erro.status : 500;
  if (status >= 500) console.error(erro);
  res.status(status).json({
    erro: status === 404 ? "Arquivo não encontrado." : "Erro interno no servidor. Tente de novo em instantes.",
  });
};
app.use(tratarErro);

const PORTA = Number(process.env.PORTA ?? 3333);
app.listen(PORTA, "0.0.0.0", () => {
  console.log(`API em http://localhost:${PORTA}/api`);
});
