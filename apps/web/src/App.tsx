import { Route, Routes } from "react-router";
import { Cabecalho } from "./componentes/Cabecalho";
import { AbasDesktop, BarraInferior } from "./componentes/Navegacao";
import { BarraOS } from "./componentes/BarraOS";
import { Estoque } from "./telas/Estoque";
import { Movimentacoes } from "./telas/Movimentacoes";
import { CatalogoMnt } from "./telas/CatalogoMnt";
import { Cadastro } from "./telas/Cadastro";
import { Etiquetas } from "./telas/Etiquetas";
import { LerCodigo } from "./telas/LerCodigo";
import { Mais } from "./telas/Mais";
import { NaoEncontrada } from "./telas/NaoEncontrada";
import { FichaItem } from "./telas/FichaItem";
import { Usuarios } from "./telas/Usuarios";
import { OrdensServico } from "./telas/OrdensServico";
import { FichaOS } from "./telas/FichaOS";
import { TrocarSenha } from "./telas/TrocarSenha";
import { Carregando, CriarSenha, Entrar, FalhaConexao } from "./telas/Acesso";
import { useSessao } from "./sessao";
import { DadosCompartilhadosProvider } from "./indicadores";
import { Aprovacoes } from "./telas/Aprovacoes";
import { Relatorios } from "./telas/Relatorios";
import { Almoxarifados } from "./telas/Almoxarifados";

export function App() {
  const { estado } = useSessao();
  switch (estado.tipo) {
    case "carregando":
      return <Carregando />;
    case "erro":
      return <FalhaConexao mensagem={estado.mensagem} />;
    case "sem-sessao":
      return <Entrar aviso={estado.aviso} />;
    case "trocar-senha":
      return <CriarSenha usuario={estado.usuario} />;
    case "logado":
      return <Sistema />;
  }
}

function Sistema() {
  return (
    <DadosCompartilhadosProvider>
      <Cabecalho />
      <div className="corpo">
        <BarraOS />
        <div className="corpo-conteudo">
          <AbasDesktop />
          <main id="conteudo">
            <Routes>
              <Route path="/" element={<Estoque />} />
              <Route path="/itens/:codigo" element={<FichaItem />} />
              <Route path="/movimentacoes" element={<Movimentacoes />} />
              <Route path="/aprovacoes" element={<Aprovacoes />} />
              <Route path="/relatorios" element={<Relatorios />} />
              <Route path="/almoxarifados" element={<Almoxarifados />} />
              <Route path="/mnt" element={<CatalogoMnt />} />
              <Route path="/cadastro/etiquetas" element={<Etiquetas />} />
              <Route path="/cadastro/:codigo?" element={<Cadastro />} />
              <Route path="/usuarios" element={<Usuarios />} />
              <Route path="/os" element={<OrdensServico />} />
              <Route path="/os/:numero" element={<FichaOS />} />
              <Route path="/conta/senha" element={<TrocarSenha />} />
              <Route path="/ler" element={<LerCodigo />} />
              <Route path="/mais" element={<Mais />} />
              <Route path="*" element={<NaoEncontrada />} />
            </Routes>
          </main>
        </div>
      </div>
      <BarraInferior />
    </DadosCompartilhadosProvider>
  );
}
