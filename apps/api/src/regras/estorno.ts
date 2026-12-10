import { z } from "zod";
import { formatarDataHora } from "./historico.js";

/*
 * Estorno (RN05): uma movimentação nunca é alterada nem apagada; um erro é corrigido com um
 * lançamento inverso, ligado ao original por `estorno_de`. O estorno desfaz a VARIAÇÃO que o
 * original causou, aplicada ao saldo de agora (não "volta" ao saldo antigo, porque pode ter
 * havido lançamentos depois):
 *   saída de 2 (5 → 3)      → estorno +2
 *   entrada de 4 (1 → 5)    → estorno −4 (recusado se o saldo de agora ficar negativo, RN01)
 *   inventário 8 → 7        → estorno +1
 *   transferência de 3      → estorno devolve 3 do destino para a origem (recusado se o destino não tiver)
 * Decisões de 08/12/2026: inventário pode ser estornado; item fora de uso não (voltar a usar antes).
 * Pedido pendente ou rejeitado não alterou o saldo: não há o que estornar (rejeitar é a forma de desfazer).
 * Pedido aprovado: a variação é a do momento da aprovação.
 */

export const MOTIVO_ESTORNO_MAXIMO = 200;

export const esquemaEstorno = z.object({
  motivo: z
    .string({ error: "Informe por que o lançamento está sendo estornado." })
    .trim()
    .min(3, { error: "Descreva por que o lançamento está sendo estornado." })
    .max(MOTIVO_ESTORNO_MAXIMO, { error: `Motivo: no máximo ${MOTIVO_ESTORNO_MAXIMO} caracteres.` }),
});

export type TipoMovimentacao = "ENTRADA" | "SAIDA" | "INVENTARIO" | "ESTORNO" | "TRANSFERENCIA";

export interface Original {
  tipo: TipoMovimentacao;
  /** Saldo da origem antes e depois (num pedido aprovado, os do momento da aprovação). */
  saldoAnterior: number;
  saldoPosterior: number;
  dataHora: Date;
}

export type Impedimento = "e-estorno" | "nao-vale" | "ja-estornado" | "sem-diferenca";

/** Por que o lançamento não pode ser estornado, ou null se pode. `vale`: alterou o saldo (RN13). */
export function impedimentoDoEstorno(original: Original, jaEstornado: boolean, vale = true): Impedimento | null {
  if (original.tipo === "ESTORNO") return "e-estorno";
  if (!vale) return "nao-vale";
  if (jaEstornado) return "ja-estornado";
  if (original.saldoPosterior === original.saldoAnterior) return "sem-diferenca";
  return null;
}

/** Saldo da origem depois do estorno, ou null se ficaria negativo (RN01). */
export function saldoAposEstorno(original: Original, saldoAtual: number): number | null {
  const s = saldoAtual - (original.saldoPosterior - original.saldoAnterior);
  return s < 0 ? null : s;
}

/** Estorno de transferência: saldo do destino depois de devolver, ou null se ficaria negativo (RN01). */
export function destinoAposEstorno(quantidade: number, saldoDestino: number): number | null {
  return saldoDestino < quantidade ? null : saldoDestino - quantidade;
}

const NOME_DO_TIPO: Record<TipoMovimentacao, string> = {
  TRANSFERENCIA: "da transferência",
  SAIDA: "da saída",
  ENTRADA: "da entrada",
  INVENTARIO: "do inventário",
  ESTORNO: "do estorno",
};

/** Observação gravada no estorno, para o histórico e o CSV: "Estorno da saída de 07/12/2026 15:52". */
export function descricaoDoEstorno(original: Original): string {
  return `Estorno ${NOME_DO_TIPO[original.tipo]} de ${formatarDataHora(original.dataHora)}`;
}
