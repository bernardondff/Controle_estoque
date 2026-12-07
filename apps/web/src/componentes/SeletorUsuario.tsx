import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { iniciais, NOME_PERFIL, useSessao } from "../sessao";

// No esboço, troca entre os usuários de teste. Com SSO, vira só o menu "Sair".
export function SeletorUsuario() {
  const { usuario, modoDev, usuariosTeste, trocarUsuario } = useSessao();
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
        aria-haspopup={modoDev ? "menu" : undefined}
        aria-expanded={modoDev ? aberto : undefined}
        aria-label={`Usuário: ${usuario.nome}, perfil ${NOME_PERFIL[usuario.perfil]}${modoDev ? ". Trocar usuário" : ""}`}
        onClick={() => modoDev && setAberto((a) => !a)}
      >
        <span className="avatar" aria-hidden>{iniciais(usuario.nome)}</span>
        <span className="usuario-nome" aria-hidden>
          {usuario.nome}
          <small>{NOME_PERFIL[usuario.perfil]}</small>
        </span>
        {modoDev && <ChevronDown className="icone" size={18} aria-hidden />}
      </button>

      {aberto && (
        <div className="menu" role="menu" aria-label="Trocar usuário de teste">
          <div className="menu-titulo">Usuário de teste (modo dev)</div>
          {usuariosTeste.map((u) => (
            <button
              key={u.id}
              type="button"
              role="menuitemradio"
              aria-checked={u.id === usuario.id}
              onClick={() => { trocarUsuario(u.id); setAberto(false); }}
            >
              <span className="avatar" aria-hidden>{iniciais(u.nome)}</span>
              <span>{u.nome}<small>{NOME_PERFIL[u.perfil]}</small></span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
