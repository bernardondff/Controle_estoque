import { buscarItem } from "../repositorios/itens.js";
import { registrarLancamento, type MovimentacaoVista } from "../repositorios/movimentacoes.js";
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
