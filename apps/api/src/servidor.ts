import express from "express";
import { autenticar } from "./auth/autenticacao.js";
import { rotasMe } from "./rotas/me.js";

const app = express();
app.use(express.json());

app.use("/api", autenticar, rotasMe);

app.use("/api", (_req, res) => {
  res.status(404).json({ erro: "Rota não encontrada." });
});

const PORTA = Number(process.env.PORTA ?? 3333);
app.listen(PORTA, "0.0.0.0", () => {
  console.log(`API em http://localhost:${PORTA}/api`);
});
