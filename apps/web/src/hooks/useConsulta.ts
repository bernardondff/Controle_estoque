import { useCallback, useEffect, useRef, useState } from "react";
import { api, ErroApi } from "../api";
import { aoMudarEstoque } from "../estoqueMudou";

/*
 * GET com atualização periódica (saldo nos outros aparelhos em ≤ 5 s, CLAUDE.md §10).
 * Pausa com a aba oculta e atualiza ao voltar. Mantém os últimos dados se uma
 * atualização falhar, para a tela não "piscar" por uma oscilação de rede.
 */
export function useConsulta<T>(caminho: string | null, intervaloMs = 4000) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true);
  const atual = useRef(caminho);
  atual.current = caminho;

  const buscar = useCallback(async () => {
    if (!caminho) return;
    try {
      const r = await api<T>(caminho);
      if (atual.current !== caminho) return; // resposta de uma busca antiga
      setDados(r);
      setErro(null);
      setStatus(null);
    } catch (e) {
      if (atual.current !== caminho) return;
      setErro(e instanceof Error ? e.message : "Erro ao carregar.");
      setStatus(e instanceof ErroApi ? e.status : null);
    } finally {
      if (atual.current === caminho) setCarregando(false);
    }
  }, [caminho]);

  useEffect(() => {
    setCarregando(true);
    void buscar();
    const pararEscuta = aoMudarEstoque(() => void buscar());
    if (!intervaloMs) return pararEscuta;
    const t = setInterval(() => document.visibilityState === "visible" && void buscar(), intervaloMs);
    const aoVoltar = () => document.visibilityState === "visible" && void buscar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(t);
      pararEscuta();
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [buscar, intervaloMs]);

  return { dados, erro, status, carregando, recarregar: buscar };
}
