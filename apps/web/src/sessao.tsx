import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, salvarUsuarioDev } from "./api";

export type Perfil = "CONSULTA" | "OPERADOR" | "ADMIN";
export interface Usuario { id: string; nome: string; email: string; perfil: Perfil }

export const NOME_PERFIL: Record<Perfil, string> = {
  CONSULTA: "Consulta",
  OPERADOR: "Operador",
  ADMIN: "Administrador",
};

const NIVEL: Record<Perfil, number> = { CONSULTA: 1, OPERADOR: 2, ADMIN: 3 };

interface Sessao {
  usuario: Usuario | null;
  modoDev: boolean;
  usuariosTeste: Usuario[];
  erro: string | null;
  pode: (minimo: Perfil) => boolean;
  trocarUsuario: (id: string) => void;
}

const Contexto = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [modoDev, setModoDev] = useState(false);
  const [usuariosTeste, setUsuariosTeste] = useState<Usuario[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const me = await api<{ usuario: Usuario; modoDev: boolean }>("/me");
      setUsuario(me.usuario);
      setModoDev(me.modoDev);
      setErro(null);
      if (me.modoDev) setUsuariosTeste(await api<Usuario[]>("/dev/usuarios"));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível identificar o usuário.");
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const trocarUsuario = useCallback((id: string) => {
    salvarUsuarioDev(id);
    void carregar();
  }, [carregar]);

  const pode = useCallback(
    (minimo: Perfil) => !!usuario && NIVEL[usuario.perfil] >= NIVEL[minimo],
    [usuario],
  );

  return (
    <Contexto.Provider value={{ usuario, modoDev, usuariosTeste, erro, pode, trocarUsuario }}>
      {children}
    </Contexto.Provider>
  );
}

export function useSessao(): Sessao {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSessao fora de SessaoProvider");
  return s;
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "")).toUpperCase();
}
