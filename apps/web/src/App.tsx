import { Route, Routes } from "react-router";
import { Cabecalho } from "./componentes/Cabecalho";
import { AbasDesktop, BarraInferior } from "./componentes/Navegacao";
import { Estoque } from "./telas/Estoque";
import { Movimentacoes } from "./telas/Movimentacoes";
import { CatalogoMnt } from "./telas/CatalogoMnt";
import { Cadastro } from "./telas/Cadastro";
import { LerCodigo } from "./telas/LerCodigo";
import { Mais } from "./telas/Mais";
import { NaoEncontrada } from "./telas/NaoEncontrada";
import { FichaItem } from "./telas/FichaItem";
import { useSessao } from "./sessao";

export function App() {
  const { erro } = useSessao();
  return (
    <>
      <Cabecalho />
      {erro && <div className="faixa-erro" role="alert">{erro}</div>}
      <AbasDesktop />
      <main id="conteudo">
        <Routes>
          <Route path="/" element={<Estoque />} />
          <Route path="/itens/:codigo" element={<FichaItem />} />
          <Route path="/movimentacoes" element={<Movimentacoes />} />
          <Route path="/mnt" element={<CatalogoMnt />} />
          <Route path="/cadastro" element={<Cadastro />} />
          <Route path="/ler" element={<LerCodigo />} />
          <Route path="/mais" element={<Mais />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Routes>
      </main>
      <BarraInferior />
    </>
  );
}
