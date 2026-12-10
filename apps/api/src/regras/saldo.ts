/*
 * Saldo por almoxarifado (atualização Storeroom, 10/12/2026). O saldo NÃO é gravado: vem das
 * movimentações que valem, em ordem do momento em que passaram a valer:
 *   ENTRADA soma · SAIDA subtrai · INVENTARIO substitui o saldo DAQUELE almoxarifado (RN16)
 *   TRANSFERENCIA subtrai da origem e soma no destino (RN15) · ESTORNO aplica o inverso do original
 *
 * Valem: as que nasceram sem pendência e as pendentes aprovadas (RN13). Uma pendente aprovada
 * vale a partir da aprovação — é quando a peça de fato sai (decisão de 10/12/2026).
 * Reservado (RN12) = soma das SAIDA/TRANSFERENCIA ainda pendentes, por almoxarifado de origem.
 * Disponível = saldo − reservado. RN01 vale sobre o disponível.
 */

export type TipoMovimentacao = "ENTRADA" | "SAIDA" | "INVENTARIO" | "ESTORNO" | "TRANSFERENCIA";

/** O que o cálculo precisa de cada movimentação que vale. */
export interface Efeito {
  tipo: TipoMovimentacao;
  quantidade: number;
  almoxarifadoId: string;
  almoxarifadoDestinoId: string | null;
  /** Variação gravada na origem (usada só no ESTORNO, que nunca é pendente). */
  saldoAnterior: number;
  saldoPosterior: number;
}

export type Saldos = Map<string, number>; // almoxarifado → saldo

/** Aplica uma movimentação que vale sobre os saldos de um item (altera o mapa). */
export function aplicarEfeito(saldos: Saldos, m: Efeito): void {
  const de = saldos.get(m.almoxarifadoId) ?? 0;
  switch (m.tipo) {
    case "ENTRADA":
      saldos.set(m.almoxarifadoId, de + m.quantidade);
      return;
    case "SAIDA":
      saldos.set(m.almoxarifadoId, de - m.quantidade);
      return;
    case "INVENTARIO":
      saldos.set(m.almoxarifadoId, m.quantidade);
      return;
    case "TRANSFERENCIA":
      saldos.set(m.almoxarifadoId, de - m.quantidade);
      if (m.almoxarifadoDestinoId) saldos.set(m.almoxarifadoDestinoId, (saldos.get(m.almoxarifadoDestinoId) ?? 0) + m.quantidade);
      return;
    case "ESTORNO":
      // Na origem, a variação gravada no estorno; no destino (estorno de transferência), devolve.
      saldos.set(m.almoxarifadoId, de + (m.saldoPosterior - m.saldoAnterior));
      if (m.almoxarifadoDestinoId) saldos.set(m.almoxarifadoDestinoId, (saldos.get(m.almoxarifadoDestinoId) ?? 0) - m.quantidade);
      return;
  }
}

/** Saldos de um item a partir das movimentações que valem, já em ordem. */
export function calcularSaldos(efeitos: Iterable<Efeito>): Saldos {
  const saldos: Saldos = new Map();
  for (const m of efeitos) aplicarEfeito(saldos, m);
  return saldos;
}

export const somaSaldos = (saldos: Saldos) => [...saldos.values()].reduce((a, b) => a + b, 0);

/* ---------------- Nova movimentação ---------------- */

export type TipoNovo = "ENTRADA" | "SAIDA" | "INVENTARIO" | "TRANSFERENCIA";

export interface Estado {
  saldo: number; // do almoxarifado de origem
  reservado: number; // pendências de saída/transferência na origem
}

export const disponivel = (e: Estado) => e.saldo - e.reservado;

/**
 * Saldo da origem depois do lançamento, ou null quando passa do disponível (RN01 + RN12).
 * Inventário (RN06/RN16) substitui o saldo daquele almoxarifado.
 */
export function saldoPosterior(tipo: TipoNovo, quantidade: number, e: Estado): number | null {
  switch (tipo) {
    case "ENTRADA":
      return e.saldo + quantidade;
    case "SAIDA":
    case "TRANSFERENCIA":
      return quantidade > disponivel(e) ? null : e.saldo - quantidade;
    case "INVENTARIO":
      return quantidade;
  }
}

/**
 * RN14: ao aprovar uma saída ou transferência, o disponível somado à reserva do próprio pedido
 * precisa comportar a quantidade. `e.reservado` já inclui o próprio pedido.
 */
export function cabeNaAprovacao(quantidade: number, e: Estado): boolean {
  const disponivelSemEstePedido = e.saldo - (e.reservado - quantidade);
  return quantidade <= disponivelSemEstePedido;
}
