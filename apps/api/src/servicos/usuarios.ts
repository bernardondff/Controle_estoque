import { gerarHash, gerarSenhaProvisoria } from "../auth/senha.js";
import {
  alterarUsuario, apagarSessoesDoUsuario, buscarPorId, buscarPorMatricula, criarUsuario, definirSenha, type Perfil, type UsuarioLista,
} from "../repositorios/usuarios.js";

export type ResultadoUsuario =
  | { tipo: "ok"; usuario: UsuarioLista; senhaProvisoria?: string }
  | { tipo: "matricula-em-uso" }
  | { tipo: "nao-encontrado" }
  | { tipo: "proprio-usuario"; mensagem: string };

/** Cria o usuário com senha provisória; ela só é devolvida agora (o banco guarda o hash). */
export async function novoUsuario(nome: string, matricula: string, perfil: Perfil): Promise<ResultadoUsuario> {
  if (await buscarPorMatricula(matricula)) return { tipo: "matricula-em-uso" };
  const senha = gerarSenhaProvisoria();
  const usuario = await criarUsuario({ nome, matricula, perfil, senhaHash: await gerarHash(senha), senhaProvisoria: true });
  return { tipo: "ok", usuario, senhaProvisoria: senha };
}

/**
 * Edita nome, perfil ou situação. O administrador não pode desativar nem rebaixar a si mesmo:
 * assim sempre resta pelo menos um administrador ativo.
 * Desativar encerra as sessões na hora; trocar o perfil vale na próxima requisição.
 */
export async function editarUsuario(
  quemEdita: string,
  id: string,
  dados: Partial<{ nome: string; perfil: Perfil; ativo: boolean }>,
): Promise<ResultadoUsuario> {
  if (!(await buscarPorId(id))) return { tipo: "nao-encontrado" };
  if (id === quemEdita && (dados.ativo === false || (dados.perfil && dados.perfil !== "ADMIN"))) {
    return { tipo: "proprio-usuario", mensagem: "Você não pode desativar nem tirar o perfil de Administrador do próprio usuário." };
  }
  const usuario = await alterarUsuario(id, dados);
  if (dados.ativo === false) await apagarSessoesDoUsuario(id);
  return { tipo: "ok", usuario };
}

/** Gera nova senha provisória, desbloqueia e encerra as sessões do usuário. */
export async function redefinirSenha(quemEdita: string, id: string): Promise<ResultadoUsuario> {
  const u = await buscarPorId(id);
  if (!u) return { tipo: "nao-encontrado" };
  if (id === quemEdita) return { tipo: "proprio-usuario", mensagem: "Para a sua própria senha, use “Trocar senha” no menu do usuário." };
  const senha = gerarSenhaProvisoria();
  await definirSenha(id, await gerarHash(senha), true);
  await apagarSessoesDoUsuario(id);
  const usuario = await alterarUsuario(id, {});
  return { tipo: "ok", usuario, senhaProvisoria: senha };
}
