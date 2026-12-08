import { randomBytes } from "node:crypto";
import { conferirSenha, gerarHash, normalizarMatricula, problemaNaSenhaNova } from "../auth/senha.js";
import {
  apagarSessoesDoUsuario, buscarPorId, buscarPorMatricula, criarSessao, definirSenha, registrarAcesso, registrarFalha,
  type UsuarioSessao,
} from "../repositorios/usuarios.js";

export const TENTATIVAS_ANTES_DO_BLOQUEIO = 5;
export const BLOQUEIO_MS = 15 * 60 * 1000;
export const SESSAO_PERSISTENTE_MS = 30 * 24 * 60 * 60 * 1000; // "manter conectado": 30 dias
export const SESSAO_CURTA_MS = 12 * 60 * 60 * 1000; // sem marcar: até fechar o navegador, no máximo 12 h

export type ResultadoLogin =
  | { tipo: "ok"; token: string; expiraEm: Date; persistente: boolean; usuario: UsuarioSessao; precisaTrocarSenha: boolean }
  | { tipo: "incorreto" }
  | { tipo: "bloqueado"; minutos: number }
  | { tipo: "desativado" };

export async function entrar(matriculaDigitada: string, senha: string, manterConectado: boolean): Promise<ResultadoLogin> {
  const matricula = normalizarMatricula(matriculaDigitada);
  const u = await buscarPorMatricula(matricula);
  const agora = Date.now();

  if (u?.bloqueadoAte && u.bloqueadoAte.getTime() > agora) {
    return { tipo: "bloqueado", minutos: Math.ceil((u.bloqueadoAte.getTime() - agora) / 60000) };
  }

  const confere = await conferirSenha(senha, u?.senhaHash ?? null); // mesmo tempo com ou sem matrícula
  if (!u || !confere) {
    if (u) {
      const tentativas = u.tentativasFalhas + 1;
      if (tentativas >= TENTATIVAS_ANTES_DO_BLOQUEIO) {
        await registrarFalha(u.id, 0, new Date(agora + BLOQUEIO_MS));
        return { tipo: "bloqueado", minutos: BLOQUEIO_MS / 60000 };
      }
      await registrarFalha(u.id, tentativas, null);
    }
    return { tipo: "incorreto" };
  }
  // Só revela "desativado" para quem acertou a senha.
  if (!u.ativo) return { tipo: "desativado" };

  await registrarAcesso(u.id);
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(agora + (manterConectado ? SESSAO_PERSISTENTE_MS : SESSAO_CURTA_MS));
  await criarSessao(token, u.id, manterConectado, expiraEm);
  return {
    tipo: "ok",
    token,
    expiraEm,
    persistente: manterConectado,
    usuario: { id: u.id, nome: u.nome, matricula: u.matricula, perfil: u.perfil },
    precisaTrocarSenha: u.senhaProvisoria,
  };
}

export type ResultadoTroca = { tipo: "ok" } | { tipo: "senha-atual-errada" } | { tipo: "invalida"; mensagem: string };

/**
 * Troca a própria senha. Encerra as outras sessões do usuário (mantém a atual).
 * No primeiro acesso (senha provisória), a pessoa acabou de entrar com ela: não pede de novo.
 */
export async function trocarSenha(usuarioId: string, tokenAtual: string, senhaAtual: string, novaSenha: string): Promise<ResultadoTroca> {
  const u = await buscarPorId(usuarioId);
  if (!u) return { tipo: "senha-atual-errada" };
  if (!u.senhaProvisoria && !(await conferirSenha(senhaAtual, u.senhaHash))) return { tipo: "senha-atual-errada" };
  const problema = problemaNaSenhaNova(novaSenha, u.matricula);
  if (problema) return { tipo: "invalida", mensagem: problema };
  if (await conferirSenha(novaSenha, u.senhaHash)) {
    return { tipo: "invalida", mensagem: u.senhaProvisoria ? "A senha nova deve ser diferente da provisória." : "A senha nova deve ser diferente da atual." };
  }
  await definirSenha(u.id, await gerarHash(novaSenha), false);
  await apagarSessoesDoUsuario(u.id, tokenAtual);
  return { tipo: "ok" };
}
