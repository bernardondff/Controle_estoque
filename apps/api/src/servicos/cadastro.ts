import {
  adicionarFoto,
  atualizarItem,
  buscarItem,
  contarFotos,
  contarMovimentacoesDoItem,
  criarItem,
  listarItensCadastro,
  proximoNumero,
  removerFoto,
  tornarPrincipal,
} from "../repositorios/itens.js";
import {
  ajustarPorCategoria,
  erroDosNiveis,
  formatarCodigo,
  MAXIMO_FOTOS,
  nomesParecidos,
  type EdicaoItem,
  type NovoItem,
} from "../regras/cadastro.js";
import { urlFoto } from "./estoque.js";
import { apagarArquivoFoto, gravarFoto, prepararFoto } from "./imagens.js";

export interface ItemListaCadastro {
  codigo: string;
  nome: string;
  categoria: "EST" | "MNT";
  etiquetaMnt: string | null;
  ativo: boolean;
  foto: string | null;
  temMovimentacoes: boolean;
}

export async function listarCadastro(): Promise<ItemListaCadastro[]> {
  return (await listarItensCadastro()).map(({ fotoPrincipal, movimentacoes, numero: _n, ...i }) => ({
    ...i,
    foto: fotoPrincipal ? urlFoto(fotoPrincipal) : null,
    temMovimentacoes: movimentacoes > 0,
  }));
}

export async function proximoCodigo(): Promise<string> {
  return formatarCodigo(await proximoNumero());
}

/** RN09: itens com nome parecido, para o Administrador conferir antes de cadastrar. */
export async function itensParecidos(nome: string, exceto?: string): Promise<ItemListaCadastro[]> {
  if (nome.trim().length < 3) return [];
  return (await listarCadastro()).filter((i) => i.codigo !== exceto && nomesParecidos(nome, i.nome)).slice(0, 6);
}

export async function cadastrarItem(dados: NovoItem): Promise<string> {
  const ajustado = ajustarPorCategoria(dados, dados.categoria);
  return criarItem({ ...ajustado, estoqueMinimo: ajustado.estoqueMinimo ?? 0 }, formatarCodigo);
}

export type ResultadoEdicao =
  | { tipo: "ok" }
  | { tipo: "nao-encontrado" }
  | { tipo: "categoria-travada"; movimentacoes: number }
  | { tipo: "niveis-invalidos"; campo: string; mensagem: string };

export async function editarItem(codigo: string, dados: EdicaoItem): Promise<ResultadoEdicao> {
  const atual = await buscarItem(codigo);
  if (!atual) return { tipo: "nao-encontrado" };

  const categoria = dados.categoria ?? atual.categoria;
  if (categoria !== atual.categoria) {
    // Um item com histórico não troca de categoria: EST→MNT deixaria saldo num item sem saldo (RN03).
    const movimentacoes = await contarMovimentacoesDoItem(codigo);
    if (movimentacoes > 0) return { tipo: "categoria-travada", movimentacoes };
  }
  const ajustado = ajustarPorCategoria(dados, categoria);
  // RN17 sobre o resultado: o que veio no PATCH mais o que já estava gravado.
  const erro = erroDosNiveis({
    estoqueMinimo: ajustado.estoqueMinimo ?? atual.estoqueMinimo,
    pontoReposicao: ajustado.pontoReposicao ?? atual.pontoReposicao,
    estoqueMaximo: ajustado.estoqueMaximo ?? atual.estoqueMaximo,
  });
  if (erro) return { tipo: "niveis-invalidos", ...erro };
  await atualizarItem(codigo, ajustado);
  return { tipo: "ok" };
}

/* ---------------- Fotos ---------------- */

export type ResultadoFoto =
  | { tipo: "ok"; foto: { id: number; url: string; ordem: number } }
  | { tipo: "nao-encontrado" }
  | { tipo: "limite" };

export async function enviarFoto(codigo: string, original: Buffer): Promise<ResultadoFoto> {
  if (!(await buscarItem(codigo))) return { tipo: "nao-encontrado" };
  if ((await contarFotos(codigo)) >= MAXIMO_FOTOS) return { tipo: "limite" };
  const jpeg = await prepararFoto(original); // ImagemInvalida sobe para a rota (400)
  const caminho = await gravarFoto(codigo, jpeg);
  const { id, ordem } = await adicionarFoto(codigo, caminho);
  return { tipo: "ok", foto: { id, url: urlFoto(caminho), ordem } };
}

export async function excluirFoto(codigo: string, id: number): Promise<boolean> {
  const caminho = await removerFoto(codigo, id);
  if (!caminho) return false;
  await apagarArquivoFoto(caminho).catch(() => undefined);
  return true;
}

export async function definirFotoPrincipal(codigo: string, id: number): Promise<boolean> {
  return tornarPrincipal(codigo, id);
}
