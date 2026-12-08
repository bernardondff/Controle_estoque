import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ErroApi, EVENTO_SESSAO } from "./api";

export type Perfil = "CONSULTA" | "OPERADOR" | "ADMIN";
export interface Usuario { id: string; nome: string; matricula: string; perfil: Perfil }

export const NOME_PERFIL: Record<Perfil, string> = {
  CONSULTA: "Consulta",
  OPERADOR: "Operador",
  ADMIN: "Administrador",
};

const NIVEL: Record<Perfil, number> = { CONSULTA: 1, OPERADOR: 2, ADMIN: 3 };

interface RespostaSessao { usuario: Usuario; precisaTrocarSenha: boolean }

type Estado =
  | { tipo: "carregando" }
  | { tipo: "sem-sessao"; aviso?: string }
  | { tipo: "trocar-senha"; usuario: Usuario }
  | { tipo: "logado"; usuario: Usuario }
  | { tipo: "erro"; mensagem: string };

interface Sessao {
  estado: Estado;
  usuario: Usuario | null;
  pode: (minimo: Perfil) => boolean;
  entrar: (matricula: string, senha: string, manterConectado: boolean) => Promise<void>;
  criarSenha: (novaSenha: string, senhaAtual?: string) => Promise<void>;
  sair: () => Promise<void>;
  recarregar: () => Promise<void>;
}

const Contexto = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: "carregando" });

  const aplicar = useCallback((r: RespostaSessao) => {
    setEstado(r.precisaTrocarSenha ? { tipo: "trocar-senha", usuario: r.usuario } : { tipo: "logado", usuario: r.usuario });
  }, []);

  const recarregar = useCallback(async () => {
    try {
      aplicar(await api<RespostaSessao>("/me"));
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) {
        setEstado((atual) => ({
          tipo: "sem-sessao",
          aviso: atual.tipo === "logado" ? "Sua sessão terminou. Entre de novo." : undefined,
        }));
      } else {
        setEstado({ tipo: "erro", mensagem: e instanceof Error ? e.message : "Não foi possível verificar o login." });
      }
    }
  }, [aplicar]);

  useEffect(() => { void recarregar(); }, [recarregar]);

  // Qualquer chamada que receba "sessão terminou" ou "crie sua senha" reavalia a sessão.
  useEffect(() => {
    const aoMudar = () => void recarregar();
    window.addEventListener(EVENTO_SESSAO, aoMudar);
    return () => window.removeEventListener(EVENTO_SESSAO, aoMudar);
  }, [recarregar]);

  const entrar = useCallback(async (matricula: string, senha: string, manterConectado: boolean) => {
    aplicar(await api<RespostaSessao>("/auth/entrar", { method: "POST", body: JSON.stringify({ matricula, senha, manterConectado }) }));
  }, [aplicar]);

  const criarSenha = useCallback(async (novaSenha: string, senhaAtual?: string) => {
    aplicar(await api<RespostaSessao>("/auth/trocar-senha", { method: "POST", body: JSON.stringify({ novaSenha, senhaAtual }) }));
  }, [aplicar]);

  const sair = useCallback(async () => {
    await api("/auth/sair", { method: "POST" }).catch(() => {});
    setEstado({ tipo: "sem-sessao" });
  }, []);

  const usuario = estado.tipo === "logado" || estado.tipo === "trocar-senha" ? estado.usuario : null;
  const pode = useCallback(
    (minimo: Perfil) => estado.tipo === "logado" && NIVEL[estado.usuario.perfil] >= NIVEL[minimo],
    [estado],
  );

  return (
    <Contexto.Provider value={{ estado, usuario, pode, entrar, criarSenha, sair, recarregar }}>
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
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}
