import { z } from "zod";
import { FUSO } from "./historico.js";

/*
 * Relatórios (RF24, RF25 — atualização Storeroom, 10/12/2026). Funções puras: o serviço
 * busca as movimentações que valem e não foram estornadas, e estas funções agregam.
 */

/** RN18: quanto comprar para chegar ao máximo (mínimo 0). Sem máximo definido → null ("defina o máximo"). */
export function quantidadeParaComprar(saldoTotal: number, estoqueMaximo: number): number | null {
  if (estoqueMaximo <= 0) return null;
  return Math.max(0, estoqueMaximo - saldoTotal);
}

const fmtMes = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit" });

/** "aaaa-mm" do instante, no fuso de São Paulo. */
export const mesDe = (d: Date) => fmtMes.format(d).slice(0, 7);

/** Os últimos `n` meses (aaaa-mm), do mais antigo ao atual. */
export function ultimosMeses(n: number, agora = new Date()): string[] {
  const [a, m] = mesDe(agora).split("-").map(Number);
  return Array.from({ length: n }, (_, k) => {
    const total = a * 12 + (m - 1) - (n - 1 - k);
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
  });
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-12" → "dez/2026". */
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return `${MESES[m - 1]}/${a}`;
}

export interface LancamentoRelatorio {
  tipo: "ENTRADA" | "SAIDA";
  quantidade: number;
  dataHora: Date;
}

export interface MovimentoMes {
  mes: string;
  rotulo: string;
  entradas: number;
  saidas: number;
}

/** Entradas × saídas por mês (sem transferência e inventário), meses sem movimento com zero. */
export function movimentoMensal(lancamentos: LancamentoRelatorio[], meses: number, agora = new Date()): MovimentoMes[] {
  const linhas = new Map(ultimosMeses(meses, agora).map((mes) => [mes, { mes, rotulo: rotuloMes(mes), entradas: 0, saidas: 0 }]));
  for (const l of lancamentos) {
    const linha = linhas.get(mesDe(l.dataHora));
    if (!linha) continue;
    if (l.tipo === "ENTRADA") linha.entradas += l.quantidade;
    else linha.saidas += l.quantidade;
  }
  return [...linhas.values()];
}

export interface PosicaoRanking {
  chave: string;
  quantidade: number;
}

/** Soma por chave e devolve as maiores, empate decidido pela chave (ordem estável). */
export function ranking(linhas: { chave: string; quantidade: number }[], limite: number): PosicaoRanking[] {
  const soma = new Map<string, number>();
  for (const l of linhas) soma.set(l.chave, (soma.get(l.chave) ?? 0) + l.quantidade);
  return [...soma.entries()]
    .map(([chave, quantidade]) => ({ chave, quantidade }))
    .sort((a, b) => b.quantidade - a.quantidade || a.chave.localeCompare(b.chave, "pt-BR"))
    .slice(0, limite);
}

const inteiro = (min: number, max: number, padrao: number, nome: string) =>
  z.preprocess(
    (v) => (v === undefined || v === "" ? undefined : Number(v)),
    z
      .number({ error: `${nome} deve ser um número.` })
      .int({ error: `${nome} deve ser um número inteiro.` })
      .min(min, { error: `${nome} deve ser no mínimo ${min}.` })
      .max(max, { error: `${nome} deve ser no máximo ${max}.` })
      .default(padrao),
  );

export const esquemaMovimentoMensal = z.object({ meses: inteiro(1, 24, 6, "Meses") });

export const esquemaConsumo = z.object({
  dias: inteiro(1, 730, 90, "Dias"),
  por: z.enum(["item", "estacao"], { error: "Use por=item ou por=estacao." }).default("item"),
  limite: inteiro(1, 100, 8, "Limite"),
});
