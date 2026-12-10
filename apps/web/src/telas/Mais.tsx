import { Link } from "react-router";
import { BarChart3, ClipboardCheck, ClipboardList, Database, KeyRound, LogOut, SquarePlus, Users, Warehouse } from "lucide-react";
import { NOME_PERFIL, useSessao } from "../sessao";
import { useIndicadores } from "../indicadores";
import { Contador } from "../componentes/Navegacao";

export function Mais() {
  const { pode, usuario, sair } = useSessao();
  const pendentes = useIndicadores()?.aguardandoAprovacao ?? 0;
  return (
    <>
      <h1 className="tela-titulo">Mais</h1>
      <ul className="lista-mais">
        <li>
          <Link to="/aprovacoes">
            <ClipboardCheck className="icone" size={22} aria-hidden />Aprovações
            <Contador n={pendentes} rotulo="aguardando aprovação" />
          </Link>
        </li>
        <li><Link to="/relatorios"><BarChart3 className="icone" size={22} aria-hidden />Relatórios</Link></li>
        <li><Link to="/os"><ClipboardList className="icone" size={22} aria-hidden />Ordens de serviço</Link></li>
        <li><Link to="/mnt"><Database className="icone" size={22} aria-hidden />MNT · Oracle</Link></li>
        {pode("ADMIN") && (
          <>
            <li><Link to="/cadastro"><SquarePlus className="icone" size={22} aria-hidden />Cadastro de itens</Link></li>
            <li><Link to="/almoxarifados"><Warehouse className="icone" size={22} aria-hidden />Almoxarifados</Link></li>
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
