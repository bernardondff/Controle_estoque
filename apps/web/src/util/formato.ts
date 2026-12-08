const FUSO = "America/Sao_Paulo";

const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const fmtCurta = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

/** dd/mm/aaaa HH:mm no fuso de São Paulo (CLAUDE.md §10). */
export const formatarDataHora = (iso: string) => fmtDataHora.format(new Date(iso)).replace(",", "");
/** dd/mm HH:mm, para listas compactas no celular. */
export const formatarDataCurta = (iso: string) => fmtCurta.format(new Date(iso)).replace(",", "");

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }); // aaaa-mm-dd
const fmtDiaMes = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit" });
const fmtSemana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
const fmtDataSo = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });

/** Dia (aaaa-mm-dd) de um instante no fuso de São Paulo. */
export const diaEmSaoPaulo = (d: Date | string = new Date()) => fmtDia.format(new Date(d));

/** Soma dias a uma data aaaa-mm-dd. */
export function somarDias(dia: string, dias: number): string {
  const [a, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** aaaa-mm-dd → dd/mm/aaaa. */
export const diaParaTexto = (dia: string) => dia.split("-").reverse().join("/");

export const formatarHora = (iso: string) => fmtHora.format(new Date(iso));
export const formatarSoData = (iso: string) => fmtDataSo.format(new Date(iso));

/** Rótulo do grupo de um dia na lista do celular: "Hoje, 08/12", "Ontem, 07/12", "sex., 05/12". */
export function rotuloDoDia(iso: string, hoje = diaEmSaoPaulo()): string {
  const dia = diaEmSaoPaulo(iso);
  const dm = fmtDiaMes.format(new Date(iso));
  if (dia === hoje) return `Hoje, ${dm}`;
  if (dia === somarDias(hoje, -1)) return `Ontem, ${dm}`;
  const semana = fmtSemana.format(new Date(iso));
  return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${dm}`;
}
