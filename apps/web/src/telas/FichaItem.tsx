import { useParams } from "react-router";
import { FileText } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function FichaItem() {
  const { codigo } = useParams();
  return (
    <>
      <h1 className="tela-titulo">{codigo}</h1>
      <EstadoVazio icone={FileText} titulo="Ficha do item na etapa 3">
        Galeria de fotos, saldo, mínimo, local e últimas movimentações.
      </EstadoVazio>
    </>
  );
}
