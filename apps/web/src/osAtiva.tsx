import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { OrdemServico, PrioridadeOS, StatusOS } from "./tipos";

/*
 * "OS em uso": ao escolher "Retirar peças para esta OS", as saídas seguintes já vêm com
 * estação, nº da OS e motivo preenchidos — o técnico só lê o código e confirma.
 * Fica na sessionStorage (vale só nesta aba, até encerrar).
 */
export interface OSAtiva {
  numero: string;
  titulo: string;
  estacao: string;
  motivo: string;
}

const CHAVE = "almox:os-ativa";

function ler(): OSAtiva | null {
  try {
    const v = sessionStorage.getItem(CHAVE);
    return v ? (JSON.parse(v) as OSAtiva) : null;
  } catch {
    return null;
  }
}

const Contexto = createContext<{ osAtiva: OSAtiva | null; usarOS: (os: OSAtiva | null) => void }>({
  osAtiva: null,
  usarOS: () => {},
});

export function OSAtivaProvider({ children }: { children: ReactNode }) {
  const [osAtiva, setOsAtiva] = useState<OSAtiva | null>(ler);
  const usarOS = useCallback((os: OSAtiva | null) => {
    setOsAtiva(os);
    try {
      if (os) sessionStorage.setItem(CHAVE, JSON.stringify(os));
      else sessionStorage.removeItem(CHAVE);
    } catch {
      /* sem armazenamento: vale só enquanto a página estiver aberta */
    }
  }, []);
  return <Contexto.Provider value={{ osAtiva, usarOS }}>{children}</Contexto.Provider>;
}

export const useOSAtiva = () => useContext(Contexto);

export const paraOSAtiva = (o: OrdemServico): OSAtiva => ({ numero: o.numero, titulo: o.titulo, estacao: o.estacao, motivo: o.motivo });

export const ROTULO_STATUS: Record<StatusOS, string> = {
  ABERTA: "Aberta",
  EM_ANDAMENTO: "Em andamento",
  CONCLUIDA: "Concluída",
};

export const ROTULO_PRIORIDADE: Record<PrioridadeOS, string> = { ALTA: "Alta", NORMAL: "Normal", BAIXA: "Baixa" };

/** "há 3 h", "há 2 dias" — idade de uma OS na lista. */
export function haQuanto(iso: string, agora = Date.now()): string {
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}
