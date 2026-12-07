import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/*
 * Permite que uma tela esconda a barra de navegação inferior do celular.
 * Usado pela ficha do item: a barra de confirmar a movimentação toma o lugar dela.
 */
const Contexto = createContext<{ oculta: boolean; setOculta: (v: boolean) => void }>({
  oculta: false,
  setOculta: () => {},
});

export function BarraInferiorProvider({ children }: { children: ReactNode }) {
  const [oculta, setOculta] = useState(false);
  return <Contexto.Provider value={{ oculta, setOculta }}>{children}</Contexto.Provider>;
}

export const useBarraInferiorOculta = () => useContext(Contexto).oculta;

export function useOcultarBarraInferior(ocultar: boolean) {
  const { setOculta } = useContext(Contexto);
  useEffect(() => {
    setOculta(ocultar);
    return () => setOculta(false);
  }, [ocultar, setOculta]);
}
