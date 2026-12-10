import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { CircleCheck, CircleX, Hourglass, TriangleAlert, X } from "lucide-react";

/*
 * Avisos temporários (toasts): sucesso da gravação e alerta de estoque crítico (CLAUDE.md §8).
 * Anunciados ao leitor de tela pela região aria-live.
 */
export type TipoAviso = "sucesso" | "critico" | "zerado" | "repor" | "pendente" | "erro";

interface Aviso {
  id: number;
  tipo: TipoAviso;
  titulo: string;
  texto?: string;
}

const DURACAO_MS: Record<TipoAviso, number> = { sucesso: 5000, critico: 9000, zerado: 9000, repor: 8000, pendente: 7000, erro: 8000 };
const ICONE = { sucesso: CircleCheck, critico: TriangleAlert, zerado: TriangleAlert, repor: TriangleAlert, pendente: Hourglass, erro: CircleX };

const Contexto = createContext<(a: Omit<Aviso, "id">) => void>(() => {});
export const useAvisar = () => useContext(Contexto);

export function AvisosProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const proximo = useRef(1);

  const fechar = useCallback((id: number) => setAvisos((l) => l.filter((a) => a.id !== id)), []);
  const avisar = useCallback((a: Omit<Aviso, "id">) => {
    const id = proximo.current++;
    setAvisos((l) => [...l.slice(-2), { ...a, id }]); // no máximo 3 na tela
  }, []);

  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className="avisos" role="status" aria-live="polite">
        {avisos.map((a) => <CartaoAviso key={a.id} aviso={a} aoFechar={fechar} />)}
      </div>
    </Contexto.Provider>
  );
}

function CartaoAviso({ aviso, aoFechar }: { aviso: Aviso; aoFechar: (id: number) => void }) {
  const [pausado, setPausado] = useState(false);
  useEffect(() => {
    if (pausado) return;
    const t = setTimeout(() => aoFechar(aviso.id), DURACAO_MS[aviso.tipo]);
    return () => clearTimeout(t);
  }, [aviso, aoFechar, pausado]);

  const Icone = ICONE[aviso.tipo];
  return (
    <div
      className={`aviso aviso-${aviso.tipo}`}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
    >
      <Icone className="aviso-icone" size={22} aria-hidden />
      <div className="aviso-corpo">
        <b>{aviso.titulo}</b>
        {aviso.texto && <span>{aviso.texto}</span>}
      </div>
      <button type="button" className="aviso-fechar" aria-label="Fechar aviso" onClick={() => aoFechar(aviso.id)}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}

/** Aviso de estoque depois de uma movimentação que alterou o saldo (RF09: inclui o ponto de reposição). */
export function avisarNivel(
  avisar: (a: Omit<Aviso, "id">) => void,
  alerta: "critico" | "zerado" | "repor" | undefined,
  item: { nome: string; estoqueMinimo: number; pontoReposicao: number },
  saldo: number,
) {
  if (alerta === "zerado") {
    avisar({ tipo: "zerado", titulo: "Estoque zerado", texto: `${item.nome} ficou sem saldo. Providencie reposição.` });
  } else if (alerta === "critico") {
    avisar({ tipo: "critico", titulo: "Estoque crítico", texto: `${item.nome} está com ${saldo} (mínimo ${item.estoqueMinimo}). Providencie reposição.` });
  } else if (alerta === "repor") {
    avisar({ tipo: "repor", titulo: "Ponto de reposição", texto: `${item.nome} está com ${saldo} (repor em ${item.pontoReposicao}). Inclua na próxima compra.` });
  }
}
