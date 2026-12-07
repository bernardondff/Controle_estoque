import type { NextFunction, Request, Response } from "express";
import { USUARIOS_TESTE, type Perfil, type Usuario } from "./usuarios-teste.js";

/*
 * PONTO DE TROCA PARA SSO
 * -----------------------
 * No esboço, o front envia o cabeçalho `X-Usuario-Dev` com o id de um usuário
 * de teste (seletor de usuário do modo dev). Sem o cabeçalho, vale o Operador.
 *
 * Em produção (Entra ID / Azure AD), substituir `identificar()` pela validação
 * do token Bearer (JWT) e pelo mapeamento grupo → perfil. Nada fora deste
 * arquivo precisa mudar: as rotas só usam `req.usuario` e `exigirPerfil()`.
 */

declare module "express-serve-static-core" {
  interface Request {
    usuario?: Usuario;
  }
}

const MODO_DEV = process.env.NODE_ENV !== "production";

function identificar(req: Request): Usuario | undefined {
  if (!MODO_DEV) return undefined; // produção: validar token do SSO aqui
  const id = req.header("X-Usuario-Dev") ?? "u-operador";
  return USUARIOS_TESTE.find((u) => u.id === id);
}

export function autenticar(req: Request, res: Response, next: NextFunction) {
  const usuario = identificar(req);
  if (!usuario) {
    res.status(401).json({ erro: "Usuário não identificado. Entre novamente." });
    return;
  }
  req.usuario = usuario;
  next();
}

// Perfis são cumulativos: Consulta < Operador < Administrador.
const NIVEL: Record<Perfil, number> = { CONSULTA: 1, OPERADOR: 2, ADMIN: 3 };

export function temPerfil(usuario: Usuario, minimo: Perfil): boolean {
  return NIVEL[usuario.perfil] >= NIVEL[minimo];
}

export function exigirPerfil(minimo: Perfil) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario || !temPerfil(req.usuario, minimo)) {
      res.status(403).json({ erro: "Seu perfil não permite esta ação." });
      return;
    }
    next();
  };
}

export const modoDev = MODO_DEV;
