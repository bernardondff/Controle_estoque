import { createHash } from "node:crypto";
import { prisma } from "./prisma.js";

export type Perfil = "CONSULTA" | "OPERADOR" | "ADMIN";

/** O que as rotas sabem de quem está logado. */
export interface UsuarioSessao {
  id: string;
  nome: string;
  matricula: string;
  perfil: Perfil;
}

export interface UsuarioCompleto extends UsuarioSessao {
  senhaHash: string;
  senhaProvisoria: boolean;
  ativo: boolean;
  tentativasFalhas: number;
  bloqueadoAte: Date | null;
  ultimoAcesso: Date | null;
}

export interface UsuarioLista extends UsuarioSessao {
  ativo: boolean;
  senhaProvisoria: boolean;
  bloqueadoAte: Date | null;
  ultimoAcesso: Date | null;
}

const CAMPOS_LISTA = {
  id: true, nome: true, matricula: true, perfil: true, ativo: true, senhaProvisoria: true, bloqueadoAte: true, ultimoAcesso: true,
} as const;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function buscarPorMatricula(matricula: string): Promise<UsuarioCompleto | null> {
  return prisma.usuario.findUnique({ where: { matricula } });
}

export function buscarPorId(id: string): Promise<UsuarioCompleto | null> {
  return prisma.usuario.findUnique({ where: { id } });
}

export function listarUsuarios(): Promise<UsuarioLista[]> {
  return prisma.usuario.findMany({ select: CAMPOS_LISTA, orderBy: [{ ativo: "desc" }, { nome: "asc" }] });
}

export function criarUsuario(dados: { nome: string; matricula: string; perfil: Perfil; senhaHash: string; senhaProvisoria: boolean }) {
  return prisma.usuario.create({ data: dados, select: CAMPOS_LISTA });
}

export function alterarUsuario(id: string, dados: Partial<{ nome: string; perfil: Perfil; ativo: boolean }>) {
  return prisma.usuario.update({ where: { id }, data: dados, select: CAMPOS_LISTA });
}

export async function definirSenha(id: string, senhaHash: string, provisoria: boolean) {
  await prisma.usuario.update({
    where: { id },
    data: { senhaHash, senhaProvisoria: provisoria, tentativasFalhas: 0, bloqueadoAte: null },
  });
}

export async function registrarFalha(id: string, tentativas: number, bloqueadoAte: Date | null) {
  await prisma.usuario.update({ where: { id }, data: { tentativasFalhas: tentativas, bloqueadoAte } });
}

export async function registrarAcesso(id: string) {
  await prisma.usuario.update({ where: { id }, data: { tentativasFalhas: 0, bloqueadoAte: null, ultimoAcesso: new Date() } });
}

/* ---------- Sessões ---------- */

export async function criarSessao(token: string, usuarioId: string, persistente: boolean, expiraEm: Date) {
  await prisma.sessao.create({ data: { id: hashToken(token), usuarioId, persistente, expiraEm } });
}

/** Usuário dono de uma sessão válida (não expirada, usuário ativo). */
export async function usuarioDaSessao(token: string): Promise<{ usuario: UsuarioSessao; senhaProvisoria: boolean } | null> {
  const s = await prisma.sessao.findUnique({
    where: { id: hashToken(token) },
    include: { usuario: { select: { id: true, nome: true, matricula: true, perfil: true, ativo: true, senhaProvisoria: true } } },
  });
  if (!s || s.expiraEm <= new Date() || !s.usuario.ativo) return null;
  const { ativo: _a, senhaProvisoria, ...usuario } = s.usuario;
  return { usuario, senhaProvisoria };
}

export async function apagarSessao(token: string) {
  await prisma.sessao.deleteMany({ where: { id: hashToken(token) } });
}

/** Encerra as sessões do usuário (todas, ou todas menos a atual). */
export async function apagarSessoesDoUsuario(usuarioId: string, exceto?: string) {
  await prisma.sessao.deleteMany({ where: { usuarioId, ...(exceto ? { id: { not: hashToken(exceto) } } : {}) } });
}

export async function apagarSessoesVencidas() {
  await prisma.sessao.deleteMany({ where: { expiraEm: { lte: new Date() } } });
}
