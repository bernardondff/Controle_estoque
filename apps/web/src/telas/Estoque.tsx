import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { Download, LayoutGrid, PackageSearch, RefreshCw, Rows3, Search, X } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { PilulaSituacao } from "../componentes/PilulaSituacao";
import type { ItemComSaldo } from "../tipos";

type Visao = "cartoes" | "tabela";
const CHAVE_VISAO = "almox.visaoEstoque";

export function Estoque() {
  const [params, setParams] = useSearchParams();
  const busca = params.get("busca") ?? "";
  const soAlertas = params.get("situacao") === "alerta";

  const [visao, setVisao] = useState<Visao>(() =>
    localStorage.getItem(CHAVE_VISAO) === "tabela" ? "tabela" : "cartoes",
  );
  useEffect(() => localStorage.setItem(CHAVE_VISAO, visao), [visao]);

  // Vindo de "Buscar item" na leitura: foco no campo de busca visível (celular ou cabeçalho).
  const local = useLocation();
  useEffect(() => {
    if (!(local.state as { focarBusca?: boolean } | null)?.focarBusca) return;
    const celular = matchMedia("(max-width: 639px)").matches;
    document.getElementById(celular ? "busca-celular" : "campo-leitor")?.focus();
  }, [local.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const consulta = new URLSearchParams({ categoria: "EST" });
  if (busca) consulta.set("busca", busca);
  const { dados: todos, erro, carregando, recarregar } = useConsulta<ItemComSaldo[]>(`/itens?${consulta}`);

  const emAlerta = todos?.filter((i) => i.situacao === "critico" || i.situacao === "zerado") ?? [];
  const itens = soAlertas ? emAlerta : (todos ?? []);

  function alterarParam(nome: string, valor: string | null) {
    const p = new URLSearchParams(params);
    if (valor) p.set(nome, valor);
    else p.delete(nome);
    setParams(p, { replace: true });
  }

  return (
    <>
      <div className="estoque-topo">
        <h1 className="tela-titulo">Estoque</h1>
        {todos && (
          <span className="estoque-conta">
            {itens.length} {itens.length === 1 ? "item" : "itens"}
          </span>
        )}
        <div className="estoque-acoes">
          <div className="filtros" role="group" aria-label="Filtrar por situação">
            <button type="button" className="chip" aria-pressed={!soAlertas} onClick={() => alterarParam("situacao", null)}>
              Todos
            </button>
            <button type="button" className="chip" aria-pressed={soAlertas} onClick={() => alterarParam("situacao", "alerta")}>
              Críticos e zerados{todos ? ` (${emAlerta.length})` : ""}
            </button>
          </div>
          <div className="alternar-visao" role="group" aria-label="Modo de exibição">
            <button type="button" aria-pressed={visao === "cartoes"} aria-label="Ver em cartões" title="Cartões" onClick={() => setVisao("cartoes")}>
              <LayoutGrid size={20} aria-hidden />
            </button>
            <button type="button" aria-pressed={visao === "tabela"} aria-label="Ver em tabela" title="Tabela" onClick={() => setVisao("tabela")}>
              <Rows3 size={20} aria-hidden />
            </button>
          </div>
          <a className="exportar-saldo" href="/api/exportar/saldo.csv" download title="Exportar saldo (CSV, abre no Excel)" aria-label="Exportar saldo (CSV, abre no Excel)">
            <Download size={20} aria-hidden />
            <span>Exportar saldo</span>
          </a>
        </div>
      </div>

      <BuscaCelular valor={busca} aoMudar={(v) => alterarParam("busca", v || null)} />

      {busca && (
        <p className="busca-ativa">
          Resultados para “{busca}”
          <button type="button" className="link" onClick={() => alterarParam("busca", null)}>
            <X size={16} aria-hidden /> Limpar busca
          </button>
        </p>
      )}

      {erro && todos && (
        <p className="aviso-atualizacao" role="status">
          Sem atualização: {erro}
        </p>
      )}

      {carregando && !todos ? (
        <Carregando />
      ) : erro && !todos ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar o estoque">
          {erro}{" "}
          <button type="button" className="link" onClick={() => void recarregar()}>
            Tentar de novo
          </button>
        </EstadoVazio>
      ) : itens.length === 0 ? (
        <EstadoVazio icone={PackageSearch} titulo={busca ? "Nenhum item encontrado" : "Nenhum item crítico ou zerado"}>
          {busca
            ? "Confira a grafia ou busque pelo código ALM. Nomes parecidos são itens diferentes."
            : "Todos os itens estão acima do estoque mínimo."}
        </EstadoVazio>
      ) : (
        <div className={visao === "tabela" ? "visao-tabela" : "visao-cartoes"}>
          <GradeCartoes itens={itens} />
          <TabelaItens itens={itens} />
        </div>
      )}
    </>
  );
}

function BuscaCelular({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  useEffect(() => {
    if (texto === valor) return;
    const t = setTimeout(() => aoMudar(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <label className="busca-celular">
      <Search size={20} aria-hidden />
      <input
        id="busca-celular"
        type="search"
        placeholder="Buscar por nome ou código"
        aria-label="Buscar por nome ou código"
        autoComplete="off"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
    </label>
  );
}

function Minimo({ valor }: { valor: number }) {
  return valor > 0 ? <small>mín. {valor}</small> : null;
}

function GradeCartoes({ itens }: { itens: ItemComSaldo[] }) {
  return (
    <ul className="grade">
      {itens.map((i) => (
        <li key={i.codigo}>
          <Link to={`/itens/${i.codigo}`} className="card" aria-label={`${i.nome}, ${i.codigo}, saldo ${i.saldo}`}>
            <FotoItem src={i.foto} className="card-foto" />
            <div className="card-corpo">
              <h2 className="card-nome">{i.nome}</h2>
              <span className="cod">{i.codigo}</span>
              {i.local && <span className="card-local">{i.local}</span>}
              <div className="saldo">
                {i.saldo}
                <Minimo valor={i.estoqueMinimo} />
              </div>
              {i.situacao && (
                <div className="card-pilula">
                  <PilulaSituacao situacao={i.situacao} />
                </div>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TabelaItens({ itens }: { itens: ItemComSaldo[] }) {
  return (
    <div className="tabela-moldura">
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col"><span className="so-leitor-tela">Foto</span></th>
            <th scope="col">Código</th>
            <th scope="col">Item</th>
            <th scope="col">Local</th>
            <th scope="col" className="num">Mínimo</th>
            <th scope="col" className="num">Saldo</th>
            <th scope="col">Situação</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((i) => (
            <tr key={i.codigo}>
              <td className="t-foto"><FotoItem src={i.foto} className="mini" /></td>
              <td className="cod">{i.codigo}</td>
              <td><Link to={`/itens/${i.codigo}`} className="t-nome">{i.nome}</Link></td>
              <td className="suave">{i.local ?? "—"}</td>
              <td className="num suave">{i.estoqueMinimo > 0 ? i.estoqueMinimo : "—"}</td>
              <td className="num t-saldo">{i.saldo}</td>
              <td>{i.situacao && <PilulaSituacao situacao={i.situacao} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Carregando() {
  return (
    <ul className="grade" aria-busy="true" aria-label="Carregando itens">
      {Array.from({ length: 8 }, (_, k) => (
        <li key={k} className="card esqueleto" aria-hidden>
          <span className="card-foto" />
          <div className="card-corpo">
            <span className="linha" />
            <span className="linha curta" />
          </div>
        </li>
      ))}
    </ul>
  );
}
