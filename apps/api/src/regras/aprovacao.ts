import { z } from "zod";

/*
 * Aprovação de pedidos pendentes (RN13, RN14 — atualização Storeroom, 10/12/2026).
 * Só o Administrador decide. A decisão fica num registro à parte: a movimentação não muda (RN05).
 */

export const MOTIVO_REJEICAO_MAXIMO = 200;

/** RF19: rejeitar exige motivo. */
export const esquemaRejeicao = z.object({
  motivo: z
    .string({ error: "Informe por que o pedido foi rejeitado." })
    .trim()
    .min(3, { error: "Descreva por que o pedido foi rejeitado." })
    .max(MOTIVO_REJEICAO_MAXIMO, { error: `Motivo: no máximo ${MOTIVO_REJEICAO_MAXIMO} caracteres.` }),
});

export type SituacaoPedido = "pendente" | "aprovada" | "rejeitada";

/**
 * Situação de uma movimentação: null quando nasceu valendo (sem pendência);
 * pendente sem decisão; aprovada ou rejeitada conforme o registro de aprovação.
 */
export function situacaoDoPedido(pendente: boolean, decisao: { aprovada: boolean } | null): SituacaoPedido | null {
  if (!pendente) return null;
  if (!decisao) return "pendente";
  return decisao.aprovada ? "aprovada" : "rejeitada";
}

/** A movimentação altera o saldo? (RN13: pendente não; aprovada sim; rejeitada nunca.) */
export const vale = (pendente: boolean, decisao: { aprovada: boolean } | null) =>
  !pendente || decisao?.aprovada === true;
