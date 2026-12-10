import { z } from "zod";

/*
 * Filtros do histórico de movimentações (GET /api/movimentacoes e exportação CSV).
 * Datas chegam como aaaa-mm-dd e valem como dias inteiros no fuso de São Paulo.
 */

export const FUSO = "America/Sao_Paulo";
export const POR_PAGINA_PADRAO = 50;
export const POR_PAGINA_MAXIMO = 1000;

const DIA = 24 * 60 * 60 * 1000;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Diferença, em minutos, entre o horário de São Paulo e o UTC num instante (hoje −180). */
function deslocamentoSaoPaulo(instante: Date): number {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO, hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(instante);
  const v = (t: string) => Number(partes.find((p) => p.type === t)!.value);
  const comoUtc = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  return Math.round((comoUtc - instante.getTime()) / 60000);
}

/** Instante em que começa o dia aaaa-mm-dd em São Paulo. */
export function inicioDoDia(data: string): Date {
  const [a, m, d] = data.split("-").map(Number);
  const meiaNoiteUtc = Date.UTC(a, m - 1, d);
  return new Date(meiaNoiteUtc - deslocamentoSaoPaulo(new Date(meiaNoiteUtc + 12 * 3600 * 1000)) * 60000);
}

/** Instante em que termina o dia (exclusivo: começo do dia seguinte). */
export function fimDoDia(data: string): Date {
  const [a, m, d] = data.split("-").map(Number);
  return inicioDoDia(new Date(Date.UTC(a, m - 1, d) + DIA).toISOString().slice(0, 10));
}

function dataValida(texto: string): boolean {
  if (!FORMATO_DATA.test(texto)) return false;
  const [a, m, d] = texto.split("-").map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const vazio = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const texto = (max: number, nome: string) =>
  z.preprocess(vazio, z.string().trim().max(max, { error: `${nome} muito longo.` }).optional());
const data = (nome: string) =>
  z.preprocess(
    vazio,
    z.string().refine(dataValida, { error: `${nome}: use uma data válida (aaaa-mm-dd).` }).optional(),
  );
const inteiro = (min: number, max: number, padrao: number, nome: string) =>
  z.preprocess(
    (v) => (vazio(v) === undefined ? undefined : Number(v)),
    z
      .number({ error: `${nome} deve ser um número.` })
      .int({ error: `${nome} deve ser um número inteiro.` })
      .min(min, { error: `${nome} deve ser no mínimo ${min}.` })
      .max(max, { error: `${nome} deve ser no máximo ${max}.` })
      .default(padrao),
  );

export const esquemaFiltrosHistorico = z
  .object({
    item: texto(100, "Item"),
    de: data("Data inicial"),
    ate: data("Data final"),
    estacao: texto(80, "Estação"),
    os: texto(80, "OS"),
    usuario: texto(64, "Usuário"),
    tipo: z.preprocess(
      vazio,
      z
        .enum(["ENTRADA", "SAIDA", "TRANSFERENCIA", "INVENTARIO", "ESTORNO"], {
          error: "Use ENTRADA, SAIDA, TRANSFERENCIA, INVENTARIO ou ESTORNO.",
        })
        .optional(),
    ),
    almoxarifado: z.preprocess(
      (v) => (typeof v === "string" ? v.trim().toLowerCase() || undefined : v),
      z.string().max(60, { error: "Almoxarifado inválido." }).optional(),
    ),
    situacao: z.preprocess(
      vazio,
      z.enum(["pendente", "aprovada", "rejeitada"], { error: "Use pendente, aprovada ou rejeitada." }).optional(),
    ),
    pagina: inteiro(1, 100000, 1, "Página"),
    porPagina: inteiro(1, POR_PAGINA_MAXIMO, POR_PAGINA_PADRAO, "Itens por página"),
  })
  .refine((f) => !f.de || !f.ate || f.de <= f.ate, {
    path: ["ate"],
    error: "A data final não pode ser anterior à inicial.",
  });

export type FiltrosHistorico = z.infer<typeof esquemaFiltrosHistorico>;

/** dd/mm/aaaa HH:mm no fuso de São Paulo (CLAUDE.md §10). */
const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export const formatarDataHora = (d: Date) => fmtDataHora.format(d).replace(",", "");

/** aaaa-mm-dd de hoje em São Paulo (nome de arquivo do CSV). */
export const hojeEmSaoPaulo = (agora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
