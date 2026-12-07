import { Database } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function CatalogoMnt() {
  return (
    <>
      <h1 className="tela-titulo">Catálogo MNT</h1>
      <p className="tela-sub">Itens controlados no Oracle. Aqui só para identificação, sem saldo.</p>
      <EstadoVazio icone={Database} titulo="Catálogo na etapa 7" />
    </>
  );
}
