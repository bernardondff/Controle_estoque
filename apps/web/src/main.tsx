import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/500.css";
import "@fontsource/fira-sans/600.css";
import "./estilos/tokens.css";
import "./estilos/base.css";
import "./estilos/estoque.css";
import "./estilos/ficha.css";
import "./estilos/ler.css";
import "./estilos/avisos.css";
import "./estilos/acesso.css";
import "./estilos/usuarios.css";
import "./estilos/historico.css";
import "./estilos/cadastro.css";
import "./estilos/etiquetas.css";
import "./estilos/os.css";
import "./estilos/storeroom.css";
import { SessaoProvider } from "./sessao";
import { BarraInferiorProvider } from "./barraInferior";
import { OSAtivaProvider } from "./osAtiva";
import { AvisosProvider } from "./avisos";
import { App } from "./App";

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <BrowserRouter>
      <SessaoProvider>
        <BarraInferiorProvider>
          <AvisosProvider>
            <OSAtivaProvider>
              <App />
            </OSAtivaProvider>
          </AvisosProvider>
        </BarraInferiorProvider>
      </SessaoProvider>
    </BrowserRouter>
  </StrictMode>,
);
