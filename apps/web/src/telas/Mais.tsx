import { Link } from "react-router";
import { Database, SquarePlus } from "lucide-react";
import { useSessao } from "../sessao";

export function Mais() {
  const { pode } = useSessao();
  return (
    <>
      <h1 className="tela-titulo">Mais</h1>
      <ul className="lista-mais">
        <li><Link to="/mnt"><Database className="icone" size={22} aria-hidden />Catálogo MNT</Link></li>
        {pode("ADMIN") && (
          <li><Link to="/cadastro"><SquarePlus className="icone" size={22} aria-hidden />Cadastro de itens</Link></li>
        )}
      </ul>
    </>
  );
}
