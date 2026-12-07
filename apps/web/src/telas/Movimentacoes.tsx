import { ArrowLeftRight } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function Movimentacoes() {
  return (
    <>
      <h1 className="tela-titulo">Movimentações</h1>
      <EstadoVazio icone={ArrowLeftRight} titulo="Histórico na etapa 6">
        Entradas, saídas e inventários com filtros e exportação para Excel.
      </EstadoVazio>
    </>
  );
}
