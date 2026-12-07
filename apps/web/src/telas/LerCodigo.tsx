import { ScanLine } from "lucide-react";
import { EstadoVazio } from "../componentes/EstadoVazio";

export function LerCodigo() {
  return (
    <>
      <h1 className="tela-titulo">Ler código</h1>
      <EstadoVazio icone={ScanLine} titulo="Leitura pela câmera na etapa 4">
        Aponte a câmera para o QR ou código de barras da etiqueta e a ficha do item abre direto.
      </EstadoVazio>
    </>
  );
}
