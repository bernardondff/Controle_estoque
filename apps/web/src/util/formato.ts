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
