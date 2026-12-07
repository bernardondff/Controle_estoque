import { useConsulta } from "./useConsulta";

// Nº de itens de estoque críticos ou zerados, para o selo do cabeçalho.
export function useContagemAlertas(): number {
  const { dados } = useConsulta<unknown[]>("/saldos?situacao=alerta");
  return dados?.length ?? 0;
}
