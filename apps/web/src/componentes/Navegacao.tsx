import { NavLink } from "react-router";
import { ArrowLeftRight, BarChart3, ClipboardCheck, Database, Ellipsis, Package, ScanLine, SquarePlus, Users, Warehouse } from "lucide-react";
import { useSessao } from "../sessao";
import { useBarraInferiorOculta } from "../barraInferior";
import { useIndicadores } from "../indicadores";

/** Contador de pedidos aguardando aprovação (some quando é zero). */
export function Contador({ n, rotulo }: { n: number; rotulo: string }) {
  if (n <= 0) return null;
  return (
    <span className="contador" aria-label={`${n} ${rotulo}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

const ROTULO_PENDENTES = "aguardando aprovação";

export function AbasDesktop() {
  const { pode } = useSessao();
  const pendentes = useIndicadores()?.aguardandoAprovacao ?? 0;
  return (
    <nav className="abas" aria-label="Seções">
      <ul>
        <li><NavLink to="/" end><Package className="icone" size={22} aria-hidden />Estoque</NavLink></li>
        <li>
          <NavLink to="/aprovacoes">
            <span className="icone-com-contador">
              <ClipboardCheck className="icone" size={22} aria-hidden />
              <Contador n={pendentes} rotulo={ROTULO_PENDENTES} />
            </span>
            Aprovações
          </NavLink>
        </li>
        <li><NavLink to="/movimentacoes"><ArrowLeftRight className="icone" size={22} aria-hidden />Movimentações</NavLink></li>
        <li><NavLink to="/relatorios"><BarChart3 className="icone" size={22} aria-hidden />Relatórios</NavLink></li>
        <li><NavLink to="/mnt"><Database className="icone" size={22} aria-hidden />MNT · Oracle</NavLink></li>
        {pode("ADMIN") && (
          <>
            <li className="a-direita"><NavLink to="/cadastro"><SquarePlus className="icone" size={22} aria-hidden />Cadastro</NavLink></li>
            <li><NavLink to="/almoxarifados"><Warehouse className="icone" size={22} aria-hidden />Almoxarifados</NavLink></li>
            <li><NavLink to="/usuarios"><Users className="icone" size={22} aria-hidden />Usuários</NavLink></li>
          </>
        )}
      </ul>
    </nav>
  );
}

export function BarraInferior() {
  const pendentes = useIndicadores()?.aguardandoAprovacao ?? 0;
  if (useBarraInferiorOculta()) return null;
  return (
    <nav className="barra-inf" aria-label="Seções">
      <NavLink to="/" end><Package className="icone" size={22} aria-hidden />Estoque</NavLink>
      <NavLink to="/ler" className="ler">
        <span className="disco"><ScanLine className="icone" size={28} aria-hidden /></span>
        Ler código
      </NavLink>
      <NavLink to="/movimentacoes"><ArrowLeftRight className="icone" size={22} aria-hidden />Movimentações</NavLink>
      <NavLink to="/mais">
        <span className="icone-com-contador">
          <Ellipsis className="icone" size={22} aria-hidden />
          <Contador n={pendentes} rotulo={ROTULO_PENDENTES} />
        </span>
        Mais
      </NavLink>
    </nav>
  );
}
