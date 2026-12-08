import { NavLink } from "react-router";
import { ArrowLeftRight, Database, Ellipsis, Package, ScanLine, SquarePlus, Users } from "lucide-react";
import { useSessao } from "../sessao";
import { useBarraInferiorOculta } from "../barraInferior";

export function AbasDesktop() {
  const { pode } = useSessao();
  return (
    <nav className="abas" aria-label="Seções">
      <ul>
        <li><NavLink to="/" end><Package className="icone" size={22} aria-hidden />Estoque</NavLink></li>
        <li><NavLink to="/movimentacoes"><ArrowLeftRight className="icone" size={22} aria-hidden />Movimentações</NavLink></li>
        <li><NavLink to="/mnt"><Database className="icone" size={22} aria-hidden />Catálogo MNT</NavLink></li>
        {pode("ADMIN") && (
          <>
            <li className="a-direita"><NavLink to="/cadastro"><SquarePlus className="icone" size={22} aria-hidden />Cadastro</NavLink></li>
            <li><NavLink to="/usuarios"><Users className="icone" size={22} aria-hidden />Usuários</NavLink></li>
          </>
        )}
      </ul>
    </nav>
  );
}

export function BarraInferior() {
  if (useBarraInferiorOculta()) return null;
  return (
    <nav className="barra-inf" aria-label="Seções">
      <NavLink to="/" end><Package className="icone" size={22} aria-hidden />Estoque</NavLink>
      <NavLink to="/ler" className="ler">
        <span className="disco"><ScanLine className="icone" size={28} aria-hidden /></span>
        Ler código
      </NavLink>
      <NavLink to="/movimentacoes"><ArrowLeftRight className="icone" size={22} aria-hidden />Movimentações</NavLink>
      <NavLink to="/mais"><Ellipsis className="icone" size={22} aria-hidden />Mais</NavLink>
    </nav>
  );
}
