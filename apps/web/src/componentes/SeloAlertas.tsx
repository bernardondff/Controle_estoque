import { Link } from "react-router";
import { TriangleAlert } from "lucide-react";

/*
 * Selo com o nº de itens críticos ou zerados (padrão SCADA).
 * Vermelho só quando há alerta; sem alertas fica neutro.
 * A contagem real vem de GET /api/saldos na etapa 2.
 */
export function SeloAlertas({ quantidade }: { quantidade: number }) {
  const ativo = quantidade > 0;
  const rotulo = ativo
    ? `${quantidade} ${quantidade === 1 ? "item crítico ou zerado" : "itens críticos ou zerados"}`
    : "Nenhum item crítico ou zerado";
  return (
    <Link to="/?situacao=alerta" className={`selo${ativo ? " ativo" : ""}`} aria-label={rotulo} title={rotulo}>
      <TriangleAlert className="icone" size={18} aria-hidden />
      {quantidade}
    </Link>
  );
}
