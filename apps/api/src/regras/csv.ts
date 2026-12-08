/*
 * CSV para o Excel em português: separador ";", BOM UTF-8 (acentos corretos ao abrir com
 * dois cliques) e quebra de linha CRLF. Textos que começam com = + - @ recebem um apóstrofo
 * na frente, para o Excel não executar o conteúdo como fórmula.
 */

export type Celula = string | number | null | undefined;

const BOM = "﻿";
const INICIO_DE_FORMULA = /^[=+\-@\t\r]/;

export function celulaCsv(valor: Celula): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return String(valor);
  const seguro = INICIO_DE_FORMULA.test(valor) ? `'${valor}` : valor;
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function montarCsv(cabecalho: string[], linhas: Celula[][]): string {
  return BOM + [cabecalho, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n") + "\r\n";
}
