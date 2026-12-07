// RN07 — situação do item a partir do saldo e do estoque mínimo.
export type Situacao = "ok" | "critico" | "zerado";

export function situacaoDoSaldo(saldo: number, estoqueMinimo: number): Situacao {
  if (saldo <= 0) return "zerado";
  if (estoqueMinimo > 0 && saldo <= estoqueMinimo) return "critico";
  return "ok";
}

// Filtro de situação aceito pela API: "alerta" = crítico ou zerado.
export type FiltroSituacao = Situacao | "alerta";

export function atendeFiltroSituacao(s: Situacao, filtro: FiltroSituacao): boolean {
  return filtro === "alerta" ? s !== "ok" : s === filtro;
}
