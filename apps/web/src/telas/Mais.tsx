import { Link } from "react-router";
import { ClipboardList, Database, KeyRound, LogOut, SquarePlus, Users } from "lucide-react";
import { NOME_PERFIL, useSessao } from "../sessao";

export function Mais() {
  const { pode, usuario, sair } = useSessao();
  return (
    <>
      <h1 className="tela-titulo">Mais</h1>
      <ul className="lista-mais">
        <li><Link to="/os"><ClipboardList className="icone" size={22} aria-hidden />Ordens de serviço</Link></li>
        <li><Link to="/mnt"><Database className="icone" size={22} aria-hidden />Catálogo MNT</Link></li>
        {pode("ADMIN") && (
          <>
            <li><Link to="/cadastro"><SquarePlus className="icone" size={22} aria-hidden />Cadastro de itens</Link></li>
            <li><Link to="/usuarios"><Users className="icone" size={22} aria-hidden />Usuários</Link></li>
          </>
        )}
      </ul>

      {usuario && (
        <>
          <h2 className="mais-sub">
            {usuario.nome}
            <small>Matrícula {usuario.matricula} · {NOME_PERFIL[usuario.perfil]}</small>
          </h2>
          <ul className="lista-mais">
            <li><Link to="/conta/senha"><KeyRound className="icone" size={22} aria-hidden />Trocar senha</Link></li>
            <li><button type="button" onClick={() => void sair()}><LogOut className="icone" size={22} aria-hidden />Sair</button></li>
          </ul>
        </>
      )}
    </>
  );
}
