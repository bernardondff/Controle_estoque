// Sinal "o estoque mudou neste aparelho": as consultas abertas recarregam na hora,
// sem esperar o próximo ciclo de atualização (selo de alertas, lista, ficha).
const EVENTO = "almox:estoque-mudou";

export function avisarEstoqueMudou() {
  window.dispatchEvent(new Event(EVENTO));
}

export function aoMudarEstoque(fn: () => void): () => void {
  window.addEventListener(EVENTO, fn);
  return () => window.removeEventListener(EVENTO, fn);
}
