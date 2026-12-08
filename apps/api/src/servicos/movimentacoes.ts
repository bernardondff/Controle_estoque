import { buscarItem } from "../repositorios/itens.js";
import { buscarParaEstorno, registrarLancamento, type MovimentacaoVista } from "../repositorios/movimentacoes.js";
import { descricaoDoEstorno, impedimentoDoEstorno, saldoAposEstorno } from "../regras/estorno.js";
import { saldoPosterior, type NovaMovimentacao } from "../regras/movimentacao.js";
import { situacaoDoSaldo, type Situacao } from "../regras/situacao.js";

export type ResultadoRegistro =
  | { tipo: "ok"; movimentacao: MovimentacaoVista; saldo: number; situacao: Situacao; alerta?: "critico" | "zerado" }
  | { tipo: "item-nao-encontrado" }
  | { tipo: "item-mnt" }
  | { tipo: "item-inativo" }
  | { tipo: "saldo-insuficiente"; saldo: number };

export async function registrarMovimentacao(dados: NovaMovimentacao, usuarioId: string): Promise<ResultadoRegistro> {
  const item = await buscarItem(dados.item);
  if (!item) return { tipo: "item-nao-encontrado" };
  if (item.categoria === "MNT") return { tipo: "item-mnt" }; // RN03
  if (!item.ativo) return { tipo: "item-inativo" }; // RN04

  const r = await registrarLancamento(
    {
      itemCodigo: item.codigo,
      tipo: dados.tipo,
      quantidade: dados.quantidade,
      usuarioId,
      estacao: dados.tipo === "INVENTARIO" ? undefined : dados.estacao,
      os: dados.tipo === "INVENTARIO" ? undefined : dados.os,
      motivo: dados.motivo,
      observacao: dados.observacao,
    },
    (anterior) => saldoPosterior(dados.tipo, dados.quantidade, anterior),
  );
  if (!r.ok) return { tipo: "saldo-insuficiente", saldo: r.saldoAtual }; // RN01

  const saldo = r.movimentacao.saldoPosterior;
  const situacao = situacaoDoSaldo(saldo, item.estoqueMinimo); // RN07
  return {
    tipo: "ok",
    movimentacao: r.movimentacao,
    saldo,
    situacao,
    ...(situacao !== "ok" ? { alerta: situacao } : {}),
  };
}

/* ---------------- Estorno (Administrador) ---------------- */

export type ResultadoEstorno =
  | { tipo: "ok"; movimentacao: MovimentacaoVista; saldo: number; situacao: Situacao; alerta?: "critico" | "zerado" }
  | { tipo: "nao-encontrada" }
  | { tipo: "e-estorno" }
  | { tipo: "ja-estornado" }
  | { tipo: "sem-diferenca" }
  | { tipo: "item-mnt" }
  | { tipo: "item-inativo" }
  | { tipo: "saldo-insuficiente"; saldo: number };

export async function estornarMovimentacao(id: string, motivo: string, usuarioId: string): Promise<ResultadoEstorno> {
  const original = await buscarParaEstorno(id);
  if (!original) return { tipo: "nao-encontrada" };
  const impedimento = impedimentoDoEstorno(original, !!original.estorno);
  if (impedimento) return { tipo: impedimento };
  if (original.item.categoria === "MNT") return { tipo: "item-mnt" }; // RN03 (não deveria existir)
  if (!original.item.ativo) return { tipo: "item-inativo" }; // decisão 08/12: voltar a usar antes

  let r: Awaited<ReturnType<typeof registrarLancamento>>;
  try {
    r = await registrarLancamento(
      {
        itemCodigo: original.itemCodigo,
        tipo: "ESTORNO",
        quantidade: Math.abs(original.saldoPosterior - original.saldoAnterior),
        usuarioId,
        estacao: original.estacao ?? undefined,
        os: original.os ?? undefined,
        motivo,
        observacao: descricaoDoEstorno(original),
        estornoDe: original.id,
      },
      (anterior) => saldoAposEstorno(original, anterior),
    );
  } catch (e) {
    // Dois estornos simultâneos do mesmo lançamento: o índice único de estorno_de barra o segundo.
    if ((e as { code?: string }).code === "P2002") return { tipo: "ja-estornado" };
    throw e;
  }
  if (!r.ok) return { tipo: "saldo-insuficiente", saldo: r.saldoAtual }; // RN01

  const saldo = r.movimentacao.saldoPosterior;
  const situacao = situacaoDoSaldo(saldo, original.item.estoqueMinimo);
  return { tipo: "ok", movimentacao: r.movimentacao, saldo, situacao, ...(situacao !== "ok" ? { alerta: situacao } : {}) };
}
