/*
 * Interpretação do texto lido de uma etiqueta (QR, Code 128, leitor USB ou digitação).
 * O QR/Code 128 das etiquetas do almoxarifado contém o código ALM; aceitamos o código
 * dentro de um texto maior (ex.: uma URL) e em minúsculas, como alguns leitores enviam.
 */

const CODIGO_ALM = /(?<![A-Z0-9])ALM\d{6}(?!\d)/i;

/** Código ALM contido no texto lido, em maiúsculas; null se não houver. */
export function extrairCodigoAlm(texto: string): string | null {
  const achado = texto.match(CODIGO_ALM);
  return achado ? achado[0].toUpperCase() : null;
}

/**
 * Forma comparável de um nº de etiqueta MNT: sem espaços nas pontas e em maiúsculas.
 * O formato oficial da etiqueta do Oracle ainda está em aberto (CLAUDE.md §14),
 * por isso a comparação é exata além disso.
 */
export function normalizarEtiqueta(texto: string): string {
  return texto.trim().toUpperCase();
}
