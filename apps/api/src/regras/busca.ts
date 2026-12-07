// Busca tolerante a acento e caixa: "pressao" encontra "PRESSÃO".
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Todas as palavras da busca precisam aparecer em algum dos campos. */
export function correspondeBusca(busca: string, campos: (string | null | undefined)[]): boolean {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return true;
  const alvo = normalizar(campos.filter(Boolean).join(" "));
  return termos.every((t) => alvo.includes(t));
}
