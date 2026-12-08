import { Router } from "express";
import { exigirPerfil } from "../auth/autenticacao.js";
import { esquemaPedidoEtiquetas } from "../regras/etiquetas.js";
import { gerarEtiquetas } from "../servicos/etiquetas.js";
import { responderErroValidacao } from "./validacao.js";

export const rotasEtiquetas = Router();

// PDF de etiquetas (Administrador): ?codigos=ALM000020:2,ALM000023&inicio=3
rotasEtiquetas.get("/etiquetas.pdf", exigirPerfil("ADMIN"), async (req, res) => {
  const pedido = esquemaPedidoEtiquetas.safeParse(req.query);
  if (!pedido.success) return responderErroValidacao(res, pedido.error);

  const r = await gerarEtiquetas(pedido.data.codigos, pedido.data.inicio);
  if (r.tipo === "nao-encontrados") {
    res.status(404).json({ erro: `Item não encontrado: ${r.codigos.join(", ")}.`, codigos: r.codigos });
    return;
  }
  res
    .type("application/pdf")
    .set("Content-Disposition", 'inline; filename="etiquetas.pdf"')
    .set("Cache-Control", "no-store")
    .set("X-Etiquetas", String(r.etiquetas))
    .set("X-Folhas", String(r.folhas))
    .send(r.pdf);
});
