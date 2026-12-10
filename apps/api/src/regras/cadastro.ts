import { z } from "zod";
import { normalizar } from "./busca.js";

/*
 * Regras do cadastro de itens (Administrador — RN04, RN08, RN09, RN17).
 */

export const MAXIMO_FOTOS = 8;
export const ESTOQUE_MINIMO_MAXIMO = 100_000;

/** RN04: ALM + 6 dígitos, a partir do número sequencial. */
export function formatarCodigo(numero: number): string {
  if (!Number.isInteger(numero) || numero < 1 || numero > 999_999) throw new Error(`Número de item inválido: ${numero}`);
  return `ALM${String(numero).padStart(6, "0")}`;
}

const textoOpcional = (max: number, nome: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") || null : v),
    z.string().max(max, { error: `${nome}: no máximo ${max} caracteres.` }).nullable().optional(),
  );

const nivel = (rotulo: string) =>
  z
    .number({ error: `${rotulo} deve ser um número.` })
    .int({ error: `${rotulo} deve ser um número inteiro.` })
    .min(0, { error: `${rotulo} não pode ser negativo.` })
    .max(ESTOQUE_MINIMO_MAXIMO, { error: `${rotulo}: no máximo ${ESTOQUE_MINIMO_MAXIMO}.` });

const campos = {
  nome: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v),
    z
      .string({ error: "Informe o nome do item." })
      .min(2, { error: "Informe o nome do item (pelo menos 2 caracteres)." })
      .max(120, { error: "Nome: no máximo 120 caracteres." }),
  ),
  // A descrição pode ter quebras de linha: só tira espaços das pontas.
  descricao: z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || null : v),
    z.string().max(1000, { error: "Descrição: no máximo 1000 caracteres." }).nullable().optional(),
  ),
  categoria: z.enum(["EST", "MNT"], { error: "Escolha a categoria: Estoque (EST) ou MNT." }),
  etiquetaMnt: textoOpcional(40, "Etiqueta MNT"),
  estoqueMinimo: nivel("Estoque mínimo"),
  pontoReposicao: nivel("Ponto de reposição"),
  estoqueMaximo: nivel("Estoque máximo"),
  exigeAprovacao: z.boolean({ error: "Use verdadeiro ou falso para \"exige aprovação\"." }),
  local: textoOpcional(80, "Local"),
  ativo: z.boolean({ error: "Use verdadeiro ou falso para \"em uso\"." }),
};

export const esquemaNovoItem = z
  .object({
    nome: campos.nome,
    descricao: campos.descricao,
    categoria: campos.categoria,
    etiquetaMnt: campos.etiquetaMnt,
    estoqueMinimo: campos.estoqueMinimo.default(0),
    pontoReposicao: campos.pontoReposicao.default(0),
    estoqueMaximo: campos.estoqueMaximo.default(0),
    exigeAprovacao: campos.exigeAprovacao.default(false),
    local: campos.local,
  })
  .strict()
  .superRefine((d, ctx) => {
    const erro = erroDosNiveis(d);
    if (erro) ctx.addIssue({ code: "custom", path: [erro.campo], message: erro.mensagem });
  });

export const esquemaEdicaoItem = z
  .object({
    nome: campos.nome.optional(),
    descricao: campos.descricao,
    categoria: campos.categoria.optional(),
    etiquetaMnt: campos.etiquetaMnt,
    estoqueMinimo: campos.estoqueMinimo.optional(),
    pontoReposicao: campos.pontoReposicao.optional(),
    estoqueMaximo: campos.estoqueMaximo.optional(),
    exigeAprovacao: campos.exigeAprovacao.optional(),
    local: campos.local,
    ativo: campos.ativo.optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { error: "Nada para alterar." });

export type NovoItem = z.infer<typeof esquemaNovoItem>;
export type EdicaoItem = z.infer<typeof esquemaEdicaoItem>;

/**
 * Ajusta os campos à categoria: item MNT não tem níveis de estoque, local nem aprovação (é
 * controlado no Oracle); item EST não tem etiqueta MNT.
 */
export function ajustarPorCategoria<T extends Partial<NovoItem>>(dados: T, categoria: "EST" | "MNT"): T {
  return categoria === "MNT"
    ? { ...dados, estoqueMinimo: 0, pontoReposicao: 0, estoqueMaximo: 0, exigeAprovacao: false, local: null }
    : { ...dados, etiquetaMnt: null };
}

/* ---------------- Níveis de estoque (RN17) ---------------- */

export interface NiveisItem {
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
}

/**
 * RN17: mínimo ≤ ponto de reposição ≤ máximo, comparando só os definidos (0 = não definido).
 * Devolve o campo a corrigir e a mensagem, ou null.
 */
export function erroDosNiveis(n: NiveisItem): { campo: keyof NiveisItem; mensagem: string } | null {
  const { estoqueMinimo: min, pontoReposicao: rep, estoqueMaximo: max } = n;
  if (min > 0 && rep > 0 && rep < min) {
    return { campo: "pontoReposicao", mensagem: `O ponto de reposição (${rep}) não pode ser menor que o mínimo (${min}).` };
  }
  if (rep > 0 && max > 0 && max < rep) {
    return { campo: "estoqueMaximo", mensagem: `O máximo (${max}) não pode ser menor que o ponto de reposição (${rep}).` };
  }
  if (min > 0 && max > 0 && max < min) {
    return { campo: "estoqueMaximo", mensagem: `O máximo (${max}) não pode ser menor que o mínimo (${min}).` };
  }
  return null;
}

/* ---------------- Nomes parecidos (RN09) ---------------- */

const compacto = (t: string) => normalizar(t).replace(/[^a-z0-9]/g, "");
const palavras = (t: string) => normalizar(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 2);

/** Distância de edição (inserções, remoções e trocas de letra). */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  let anterior = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = atual;
  }
  return anterior[b.length];
}

/**
 * Dois nomes são "parecidos" quando quase todas as palavras de um aparecem no outro, quando um
 * contém o outro (ignorando espaços e sinais) ou quando diferem por poucas letras
 * (PEPERL FUCHS × PEPPERL FUCHS). Serve só para avisar: nomes parecidos continuam sendo
 * itens diferentes.
 */
export function nomesParecidos(a: string, b: string): boolean {
  const ca = compacto(a);
  const cb = compacto(b);
  if (ca.length < 3 || cb.length < 3) return ca === cb;
  if (ca === cb) return true;
  // Um nome dentro do outro, desde que não seja só uma sigla curta (TDL dentro de MANIFOLD TDL).
  const [menor, maior] = ca.length <= cb.length ? [ca, cb] : [cb, ca];
  if (maior.includes(menor) && menor.length >= 5 && menor.length / maior.length >= 0.4) return true;
  if (distancia(ca, cb) <= Math.max(1, Math.floor(Math.min(ca.length, cb.length) / 8))) return true;

  const pa = palavras(a);
  const pb = new Set(palavras(b));
  if (pa.length === 0 || pb.size === 0) return false;
  // Palavra "bate" se for igual, se uma for o começo da outra ("10" × "10BAR") ou se diferir por
  // uma letra (acentos já vêm removidos: PRESSAO × PRESSÃO são iguais).
  const bate = (p: string) =>
    pb.has(p) ||
    [...pb].some((q) => q.startsWith(p) || p.startsWith(q) || (p.length >= 4 && q.length >= 4 && distancia(p, q) <= 1));
  const comuns = pa.filter(bate).length;
  return comuns / Math.min(pa.length, pb.size) >= 0.75 && comuns >= 2;
}
