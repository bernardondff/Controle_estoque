import { Lock, SquarePlus } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { useSessao } from "../sessao";

export function Cadastro() {
  const { pode } = useSessao();
  return (
    <>
      <h1 className="tela-titulo">Cadastro</h1>
      {pode("ADMIN") ? (
        <EstadoVazio icone={SquarePlus} titulo="Cadastro de itens na etapa 7">
          Novo item, edição, fotos e etiquetas.
        </EstadoVazio>
      ) : (
        <EstadoVazio icone={Lock} titulo="Só para Administrador">
          Peça ao responsável pelo almoxarifado para cadastrar ou editar itens.
        </EstadoVazio>
      )}
    </>
  );
}
