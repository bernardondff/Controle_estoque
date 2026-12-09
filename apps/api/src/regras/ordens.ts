import { z } from "zod";
import { MOTIVOS_SAIDA } from "./movimentacao.js";

/*
 * Ordens de serviço (esboço da barra lateral de OS).
 * A OS é o "porquê" de uma saída: as peças retiradas para ela são as movimentações
 * com o mesmo nº no campo `os`. Nada aqui muda as regras de estoque (RN01–RN10).
 */

export const STATUS_OS = ["ABERTA", "EM_ANDAMENTO", "CONCLUIDA"] as const;
export const PRIORIDADES_OS = ["ALTA", "NORMAL", "BAIXA"] as const;
export type StatusOS = (typeof STATUS_OS)[number];
export type PrioridadeOS = (typeof PRIORIDADES_OS)[number];

/** Mudanças de status permitidas. Concluída pode ser reaberta (volta para em andamento). */
const TRANSICOES: Record<StatusOS, StatusOS[]> = {
  ABERTA: ["EM_ANDAMENTO", "CONCLUIDA"],
  EM_ANDAMENTO: ["ABERTA", "CONCLUIDA"],
  CONCLUIDA: ["EM_ANDAMENTO"],
};

export function podeMudarStatus(de: StatusOS, para: StatusOS): boolean {
  return TRANSICOES[de].includes(para);
}

/** Nº de OS: letras, números, espaço, ponto, barra e hífen; guardado em maiúsculas. */
const FORMATO_NUMERO = /^[A-Z0-9][A-Z0-9 ./-]*$/;
export const normalizarNumeroOS = (texto: string) => texto.trim().toUpperCase().replace(/\s+/g, " ");

const vazioParaUndefined = (v: unknown) => (typeof v === "string" ? v.trim() || undefined : v ?? undefined);

const textoObrigatorio = (max: number, falta: string, rotulo: string) =>
  z
    .string({ error: falta })
    .trim()
    .min(1, { error: falta })
    .max(max, { error: `${rotulo}: no máximo ${max} caracteres.` });

export const esquemaNovaOS = z.object({
  numero: z
    .string({ error: "Informe o nº da OS." })
    .transform(normalizarNumeroOS)
    .pipe(
      z
        .string()
        .min(1, { error: "Informe o nº da OS." })
        .max(40, { error: "Nº da OS: no máximo 40 caracteres." })
        .regex(FORMATO_NUMERO, { error: "Nº da OS: use letras, números, ponto, barra ou hífen." }),
    ),
  titulo: textoObrigatorio(120, "Descreva o serviço em poucas palavras.", "Serviço"),
  estacao: textoObrigatorio(80, "Informe a estação ou o cliente.", "Estação"),
  motivo: z.enum(MOTIVOS_SAIDA, { error: "Escolha o tipo de serviço." }),
  prioridade: z.enum(PRIORIDADES_OS, { error: "Use ALTA, NORMAL ou BAIXA." }).default("NORMAL"),
  descricao: z.preprocess(
    vazioParaUndefined,
    z.string().max(1000, { error: "Detalhes: no máximo 1000 caracteres." }).optional(),
  ),
});
export type NovaOS = z.infer<typeof esquemaNovaOS>;

export const esquemaMudarStatus = z.object({
  status: z.enum(STATUS_OS, { error: "Use ABERTA, EM_ANDAMENTO ou CONCLUIDA." }),
});

export const esquemaFiltrosOS = z.object({
  status: z.preprocess(vazioParaUndefined, z.enum(STATUS_OS, { error: "Use ABERTA, EM_ANDAMENTO ou CONCLUIDA." }).optional()),
  busca: z.preprocess(vazioParaUndefined, z.string().max(80, { error: "Busca muito longa." }).optional()),
});
export type FiltrosOS = z.infer<typeof esquemaFiltrosOS>;

/** Ordem da lista: prioridade alta primeiro, depois a mais antiga (está esperando há mais tempo). */
const PESO_PRIORIDADE: Record<PrioridadeOS, number> = { ALTA: 0, NORMAL: 1, BAIXA: 2 };
export function compararOS(
  a: { prioridade: PrioridadeOS; status: StatusOS; abertaEm: Date; concluidaEm: Date | null },
  b: typeof a,
): number {
  const fechadaA = a.status === "CONCLUIDA" ? 1 : 0;
  const fechadaB = b.status === "CONCLUIDA" ? 1 : 0;
  if (fechadaA !== fechadaB) return fechadaA - fechadaB;
  if (fechadaA) return (b.concluidaEm?.getTime() ?? 0) - (a.concluidaEm?.getTime() ?? 0); // concluídas: recentes primeiro
  return PESO_PRIORIDADE[a.prioridade] - PESO_PRIORIDADE[b.prioridade] || a.abertaEm.getTime() - b.abertaEm.getTime();
}
