import { Router } from "express";
import { modoDev } from "../auth/autenticacao.js";
import { USUARIOS_TESTE } from "../auth/usuarios-teste.js";

export const rotasMe = Router();

rotasMe.get("/me", (req, res) => {
  res.json({ usuario: req.usuario, modoDev });
});

// Só no esboço: lista para o seletor de usuário.
rotasMe.get("/dev/usuarios", (_req, res) => {
  if (!modoDev) {
    res.status(404).end();
    return;
  }
  res.json(USUARIOS_TESTE);
});
