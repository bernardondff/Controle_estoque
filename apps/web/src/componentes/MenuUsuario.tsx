import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ChevronDown, KeyRound, LogOut } from "lucide-react";
import { iniciais, NOME_PERFIL, useSessao } from "../sessao";

// Menu do usuário no cabeçalho: quem está conectado, trocar senha e sair.
export function MenuUsuario() {
  const { usuario, sair } = useSessao();
  const navegar = useNavigate();
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  if (!usuario) return null;

  return (
    <div className="usuario" ref={raiz}>
      <button
        type="button"
        className="usuario-botao"
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`${usuario.nome}, ${NOME_PERFIL[usuario.perfil]}. Abrir menu do usuário`}
        onClick={() => setAberto((a) => !a)}
      >
        <span className="avatar" aria-hidden>{iniciais(usuario.nome)}</span>
        <span className="usuario-nome" aria-hidden>
          {usuario.nome}
          <small>{NOME_PERFIL[usuario.perfil]}</small>
        </span>
        <ChevronDown className="icone" size={18} aria-hidden />
      </button>

      {aberto && (
        <div className="menu" role="menu" aria-label="Menu do usuário">
          <div className="menu-titulo">
            {usuario.nome}
            <small>Matrícula {usuario.matricula} · {NOME_PERFIL[usuario.perfil]}</small>
          </div>
          <button type="button" role="menuitem" onClick={() => { setAberto(false); navegar("/conta/senha"); }}>
            <KeyRound className="icone" size={20} aria-hidden />Trocar senha
          </button>
          <button type="button" role="menuitem" onClick={() => { setAberto(false); void sair(); }}>
            <LogOut className="icone" size={20} aria-hidden />Sair
          </button>
        </div>
      )}
    </div>
  );
}
