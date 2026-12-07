import { Link } from "react-router";
import { MapPinOff } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function NaoEncontrada() {
  return (
    <>
      <EstadoVazio icone={MapPinOff} titulo="Página não encontrada">
        Este endereço não existe. <Link to="/">Voltar ao Estoque</Link>
      </EstadoVazio>
    </>
  );
}
