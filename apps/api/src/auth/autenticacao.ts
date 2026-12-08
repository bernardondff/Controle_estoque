import type { NextFunction, Request, Response } from "express";
import { buscarPorId, usuarioDaSessao, type Perfil, type UsuarioSessao } from "../repositorios/usuarios.js";

/*
 * Autenticação por matrícula + senha (decisão de 08/12/2026, CLAUDE.md §7).
 * O login (rotas/auth.ts) grava um cookie httpOnly com um token aleatório; aqui o token
 * vira o usuário da requisição. Perfil e "ativo" são lidos do banco a cada requisição:
 * desativar ou trocar o perfil vale na hora.
 *
 * PONTO DE TROCA PARA SSO: se a TI aprovar Entra ID/Azure AD, substituir `identificar()`
 * pela validação do token Bearer. As rotas só usam `req.usuario` e `exigirPerfil()`.
 */

export type { Perfil };
export type Usuario = UsuarioSessao;

declare module "express-serve-static-core" {
  interface Request {
    usuario?: UsuarioSessao;
    tokenSessao?: string;
  }
}

export const COOKIE_SESSAO = "almox_sessao";
const EM_TESTE = process.env.NODE_ENV === "test";

// Rotas que funcionam sem login.
const PUBLICAS = new Set(["/auth/entrar"]);
// Com senha provisória, só dá para criar a senha nova (ou sair).
const PERMITIDAS_COM_SENHA_PROVISORIA = new Set(["/me", "/auth/trocar-senha", "/auth/sair"]);

export function lerCookie(req: Request, nome: string): string | undefined {
  for (const parte of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = parte.trim().split("=");
    if (k === nome) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

async function identificar(req: Request): Promise<{ usuario: UsuarioSessao; senhaProvisoria: boolean } | null> {
  // Só nos testes automáticos: identifica pelo cabeçalho, sem login.
  if (EM_TESTE && req.header("X-Usuario-Teste")) {
    const u = await buscarPorId(req.header("X-Usuario-Teste")!);
    return u?.ativo ? { usuario: { id: u.id, nome: u.nome, matricula: u.matricula, perfil: u.perfil }, senhaProvisoria: u.senhaProvisoria } : null;
  }
  const token = lerCookie(req, COOKIE_SESSAO);
  if (!token) return null;
  req.tokenSessao = token;
  return usuarioDaSessao(token);
}

export async function autenticar(req: Request, res: Response, next: NextFunction) {
  if (PUBLICAS.has(req.path)) return next();
  try {
    const sessao = await identificar(req);
    if (!sessao) {
      res.status(401).json({ erro: "Sua sessão terminou. Entre de novo.", codigo: "SEM_SESSAO" });
      return;
    }
    if (sessao.senhaProvisoria && !PERMITIDAS_COM_SENHA_PROVISORIA.has(req.path)) {
      res.status(403).json({ erro: "Crie sua senha antes de continuar.", codigo: "TROCAR_SENHA" });
      return;
    }
    req.usuario = sessao.usuario;
    (req as Request & { senhaProvisoria?: boolean }).senhaProvisoria = sessao.senhaProvisoria;
    next();
  } catch (e) {
    next(e);
  }
}

// Perfis são cumulativos: Consulta < Operador < Administrador.
const NIVEL: Record<Perfil, number> = { CONSULTA: 1, OPERADOR: 2, ADMIN: 3 };

export function temPerfil(usuario: UsuarioSessao, minimo: Perfil): boolean {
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

export const senhaProvisoriaDa = (req: Request) => (req as Request & { senhaProvisoria?: boolean }).senhaProvisoria === true;
