import { createContext, useContext, type ReactNode } from "react";
import { useConsulta } from "./hooks/useConsulta";
import type { Almoxarifado, Indicadores } from "./tipos";

/*
 * Dados lidos por várias partes da tela ao mesmo tempo (cabeçalho, abas, Estoque, formulários):
 * uma consulta só, compartilhada. Atualizam sozinhos e na hora em que o estoque muda neste aparelho.
 */

const CtxIndicadores = createContext<Indicadores | null>(null);
const CtxAlmoxarifados = createContext<{ lista: Almoxarifado[] | null; recarregar: () => void }>({ lista: null, recarregar: () => {} });

export function DadosCompartilhadosProvider({ children }: { children: ReactNode }) {
  const indicadores = useConsulta<Indicadores>("/indicadores").dados;
  const almox = useConsulta<Almoxarifado[]>("/almoxarifados", 30000);
  return (
    <CtxIndicadores.Provider value={indicadores}>
      <CtxAlmoxarifados.Provider value={{ lista: almox.dados, recarregar: () => void almox.recarregar() }}>
        {children}
      </CtxAlmoxarifados.Provider>
    </CtxIndicadores.Provider>
  );
}

/** Os 5 indicadores do topo (null enquanto carrega). */
export const useIndicadores = () => useContext(CtxIndicadores);

/** Todos os almoxarifados, ativos primeiro (null enquanto carrega). */
export const useAlmoxarifados = () => useContext(CtxAlmoxarifados);
