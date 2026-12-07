import { useSearchParams } from "react-router";
import { Package } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function Estoque() {
  const [params] = useSearchParams();
  const busca = params.get("busca");
  return (
    <>
      <h1 className="tela-titulo">Estoque</h1>
      {busca && <p className="tela-sub">Busca: “{busca}”</p>}
      <EstadoVazio icone={Package} titulo="Lista de itens na etapa 2">
        Os 31 itens com foto, saldo e situação aparecem aqui assim que o banco estiver pronto.
      </EstadoVazio>
    </>
  );
}
