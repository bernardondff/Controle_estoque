import { Router } from "express";
import { resolverLeitura } from "../servicos/leitura.js";

export const rotasLeitura = Router();

const LIMITE_CONTEUDO = 500;

// Resolve o texto lido (QR, Code 128, leitor USB ou digitação) → item.
rotasLeitura.get("/leitura/:conteudo", async (req, res) => {
  const conteudo = req.params.conteudo.trim();
  if (!conteudo || conteudo.length > LIMITE_CONTEUDO) {
    res.status(400).json({ erro: "Conteúdo lido vazio ou longo demais.", campos: { conteudo: "Leia ou digite o código de novo." } });
    return;
  }
  const item = await resolverLeitura(conteudo);
  if (!item) {
    res.status(404).json({ erro: "Nenhum item com este código.", lido: conteudo });
    return;
  }
  res.json(item);
});
