import { listarAlmoxarifados, type Almoxarifado } from "../repositorios/almoxarifados.js";
import { efeitosQueValem, reservas } from "../repositorios/movimentacoes.js";
import { aplicarEfeito, type Saldos } from "../regras/saldo.js";

/*
 * Posição de estoque por item e almoxarifado: saldo (das movimentações que valem),
 * reservado (pedidos pendentes de saída/transferência) e disponível = saldo − reservado.
 */

export interface SaldoLocal {
  almoxarifadoId: string;
  nome: string;
  ativo: boolean;
  saldo: number;
  reservado: number;
  disponivel: number;
}

export interface Posicao {
  saldos: Saldos;
  reservados: Map<string, number>;
}

/** Posição de cada item (todos, ou só os indicados). Item sem movimentação não aparece. */
export async function posicoes(itemCodigos?: string[]): Promise<Map<string, Posicao>> {
  const [efeitos, reservados] = await Promise.all([efeitosQueValem(itemCodigos), reservas(itemCodigos)]);
  const r = new Map<string, Posicao>();
  const de = (codigo: string) => {
    if (!r.has(codigo)) r.set(codigo, { saldos: new Map(), reservados: new Map() });
    return r.get(codigo)!;
  };
  for (const e of efeitos) aplicarEfeito(de(e.itemCodigo).saldos, e);
  for (const [codigo, porLocal] of reservados) de(codigo).reservados = porLocal;
  return r;
}

export const POSICAO_VAZIA: Posicao = { saldos: new Map(), reservados: new Map() };

export const saldoTotal = (p: Posicao) => [...p.saldos.values()].reduce((a, b) => a + b, 0);
export const reservadoTotal = (p: Posicao) => [...p.reservados.values()].reduce((a, b) => a + b, 0);

/**
 * Saldo de cada almoxarifado do item. `todosAtivos`: inclui os ativos mesmo com zero (ficha,
 * para escolher onde movimentar); senão só os que têm saldo ou reserva (lista). Desativados
 * aparecem só se ainda tiverem saldo ou reserva.
 */
export function saldosPorAlmoxarifado(p: Posicao, almoxarifados: Almoxarifado[], todosAtivos: boolean): SaldoLocal[] {
  return almoxarifados
    .map((a) => {
      const saldo = p.saldos.get(a.id) ?? 0;
      const reservado = p.reservados.get(a.id) ?? 0;
      return { almoxarifadoId: a.id, nome: a.nome, ativo: a.ativo, saldo, reservado, disponivel: saldo - reservado };
    })
    .filter((l) => l.saldo !== 0 || l.reservado !== 0 || (todosAtivos && l.ativo));
}

export { listarAlmoxarifados };
