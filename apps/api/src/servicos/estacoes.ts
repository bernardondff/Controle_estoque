import { estacoesCadastradas, estacoesUsadas } from "../repositorios/movimentacoes.js";
import { correspondeBusca } from "../regras/busca.js";

export interface SugestaoEstacao {
  valor: string; // texto que vai para o campo
  detalhe: string | null; // nome/cidade da estação cadastrada
}

const LIMITE = 20;

/*
 * Sugestões para o campo estação/cliente (saída) ou origem/fornecedor (entrada).
 * A lista oficial de estações ainda não existe (CLAUDE.md §14): por enquanto, as sugestões
 * vêm do que já foi digitado em lançamentos anteriores, mais a tabela `estacoes` quando preenchida.
 */
export async function sugerirEstacoes(busca: string | undefined, tipo: "SAIDA" | "ENTRADA"): Promise<SugestaoEstacao[]> {
  const [cadastradas, usadas] = await Promise.all([tipo === "SAIDA" ? estacoesCadastradas() : [], estacoesUsadas(tipo)]);

  const sugestoes: SugestaoEstacao[] = cadastradas.map((e) => ({
    valor: e.id,
    detalhe: [e.nome, e.cidade].filter(Boolean).join(" · "),
  }));
  const vistos = new Set(sugestoes.map((s) => s.valor.toUpperCase()));
  for (const u of usadas) {
    if (vistos.has(u.toUpperCase())) continue;
    vistos.add(u.toUpperCase());
    sugestoes.push({ valor: u, detalhe: null });
  }
  return sugestoes.filter((s) => !busca || correspondeBusca(busca, [s.valor, s.detalhe])).slice(0, LIMITE);
}
