import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { Download, LayoutGrid, PackageSearch, RefreshCw, Rows3, Search, Warehouse, X } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { PilulaAprovacao, PilulaSituacao } from "../componentes/PilulaSituacao";
import { useAlmoxarifados, useIndicadores } from "../indicadores";
import type { ItemComSaldo } from "../tipos";

type Visao = "cartoes" | "tabela";
const CHAVE_VISAO = "almox.visaoEstoque";

export function Estoque() {
  const [params, setParams] = useSearchParams();
  const busca = params.get("busca") ?? "";
  // "atencao" = repor, crítico ou zerado. "alerta" (selo do cabeçalho) = só crítico ou zerado.
  const filtroSituacao = params.get("situacao");
  const soAlertas = filtroSituacao === "atencao" || filtroSituacao === "alerta";
  const almoxarifado = params.get("almoxarifado") ?? "";
  const { lista: almoxarifados } = useAlmoxarifados();
  const nomeAlmox = almoxarifados?.find((a) => a.id === almoxarifado)?.nome;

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
  if (almoxarifado) consulta.set("almoxarifado", almoxarifado);
  const { dados: todos, erro, carregando, recarregar } = useConsulta<ItemComSaldo[]>(`/itens?${consulta}`);

  const emAlerta =
    todos?.filter((i) =>
      filtroSituacao === "alerta"
        ? i.situacao === "critico" || i.situacao === "zerado"
        : i.situacao === "critico" || i.situacao === "zerado" || i.situacao === "repor",
    ) ?? [];
  const itens = soAlertas ? emAlerta : (todos ?? []);

  function alterarParam(nome: string, valor: string | null) {
    const p = new URLSearchParams(params);
    if (valor) p.set(nome, valor);
    else p.delete(nome);
    setParams(p, { replace: true });
  }

  return (
    <>
      <IndicadoresTopo />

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
            <button type="button" className="chip" aria-pressed={soAlertas} onClick={() => alterarParam("situacao", "atencao")}>
              {filtroSituacao === "alerta" ? "Críticos e zerados" : "Só reposição, críticos e zerados"}
              {todos ? ` (${emAlerta.length})` : ""}
            </button>
          </div>
          {almoxarifados && almoxarifados.filter((a) => a.ativo).length > 1 && (
            <label className="filtro-almox">
              <span className="sr-only">Almoxarifado</span>
              <Warehouse size={18} aria-hidden />
              <select className="inp" value={almoxarifado} onChange={(e) => alterarParam("almoxarifado", e.target.value || null)}>
                <option value="">Todos os almoxarifados</option>
                {almoxarifados.filter((a) => a.ativo || a.id === almoxarifado).map((a) => (
                  <option key={a.id} value={a.id}>{a.nome}</option>
                ))}
              </select>
            </label>
          )}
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

      {almoxarifado && (
        <p className="busca-ativa">
          Saldo em {nomeAlmox ?? almoxarifado} (a situação considera o total de todos os almoxarifados)
          <button type="button" className="link" onClick={() => alterarParam("almoxarifado", null)}>
            <X size={16} aria-hidden /> Ver todos
          </button>
        </p>
      )}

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
        <EstadoVazio icone={PackageSearch} titulo={busca ? "Nenhum item encontrado" : "Nenhum item para repor"}>
          {busca
            ? "Confira a grafia ou busque pelo código ALM. Nomes parecidos são itens diferentes."
            : "Todos os itens estão acima do ponto de reposição e do estoque mínimo."}
        </EstadoVazio>
      ) : (
        <div className={visao === "tabela" ? "visao-tabela" : "visao-cartoes"}>
          <GradeCartoes itens={itens} almoxarifado={nomeAlmox} />
          <TabelaItens itens={itens} almoxarifado={nomeAlmox} />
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

function Niveis({ i }: { i: ItemComSaldo }) {
  const partes = [
    i.estoqueMinimo > 0 && `mín. ${i.estoqueMinimo}`,
    i.pontoReposicao > 0 && `repor ${i.pontoReposicao}`,
  ].filter(Boolean);
  // Cada parte fica inteira; a quebra, se houver, é entre elas.
  return partes.length ? (
    <small className="niveis">
      {partes.map((p, n) => <span key={n}>{n > 0 && " · "}<span className="niveis-parte">{p}</span></span>)}
    </small>
  ) : null;
}

/** Com um almoxarifado escolhido, o número grande é o saldo dele e o total aparece abaixo. */
function TotalSeFiltrado({ i, almoxarifado }: { i: ItemComSaldo; almoxarifado?: string }) {
  return almoxarifado && i.saldoTotal !== i.saldo ? <small>total {i.saldoTotal}</small> : null;
}

function GradeCartoes({ itens, almoxarifado }: { itens: ItemComSaldo[]; almoxarifado?: string }) {
  return (
    <ul className="grade">
      {itens.map((i) => (
        <li key={i.codigo}>
          <Link to={`/itens/${i.codigo}`} className="card"
            aria-label={`${i.nome}, ${i.codigo}, saldo ${i.saldo}${almoxarifado ? ` em ${almoxarifado}` : ""}`}>
            <FotoItem src={i.foto} className="card-foto" />
            <div className="card-corpo">
              <h2 className="card-nome">{i.nome}</h2>
              <span className="cod">{i.codigo}</span>
              {i.local && <span className="card-local">{i.local}</span>}
              <div className="saldo">
                {i.saldo}
                <TotalSeFiltrado i={i} almoxarifado={almoxarifado} />
                <Niveis i={i} />
              </div>
              {i.situacao && (
                <div className="card-pilula">
                  <PilulaSituacao situacao={i.situacao} />
                  {i.exigeAprovacao && <PilulaAprovacao />}
                </div>
              )}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TabelaItens({ itens, almoxarifado }: { itens: ItemComSaldo[]; almoxarifado?: string }) {
  return (
    <div className="tabela-moldura">
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col"><span className="so-leitor-tela">Foto</span></th>
            <th scope="col">Código</th>
            <th scope="col">Item</th>
            <th scope="col">Local</th>
            <th scope="col" className="num">Mín.</th>
            <th scope="col" className="num">Repor</th>
            <th scope="col" className="num">Máx.</th>
            {almoxarifado && <th scope="col" className="num">{almoxarifado}</th>}
            <th scope="col" className="num">{almoxarifado ? "Total" : "Saldo"}</th>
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
              <td className="num suave">{i.pontoReposicao > 0 ? i.pontoReposicao : "—"}</td>
              <td className="num suave">{i.estoqueMaximo > 0 ? i.estoqueMaximo : "—"}</td>
              {almoxarifado && <td className="num t-saldo">{i.saldo}</td>}
              <td className={almoxarifado ? "num suave" : "num t-saldo"}>
                {i.saldoTotal}
                {!!i.reservadoTotal && <small className="t-reservado"> ({i.reservadoTotal} reserv.)</small>}
              </td>
              <td>
                <span className="t-pilulas">
                  {i.situacao && <PilulaSituacao situacao={i.situacao} />}
                  {i.exigeAprovacao && <PilulaAprovacao />}
                </span>
              </td>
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

/** Os 5 indicadores do topo (atualização Storeroom). Cada um leva à lista ou tela correspondente. */
function IndicadoresTopo() {
  const ind = useIndicadores();
  const v = (n: number | undefined) => (n === undefined ? "–" : n.toLocaleString("pt-BR"));
  return (
    <ul className="indicadores" aria-label="Indicadores do estoque" aria-busy={!ind}>
      <li className="ind">
        <span className="ind-num">{v(ind?.itensEmControle)}</span>
        <span className="ind-rot">itens em controle</span>
      </li>
      <li className="ind">
        <span className="ind-num">{v(ind?.unidadesEmEstoque)}</span>
        <span className="ind-rot">unidades em estoque</span>
      </li>
      <li className="ind ind-repor">
        <Link to="/?situacao=atencao">
          <span className="ind-num">{v(ind?.noPontoReposicao)}</span>
          <span className="ind-rot">no ponto de reposição</span>
        </Link>
      </li>
      <li className="ind ind-alerta">
        <Link to="/?situacao=alerta">
          <span className="ind-num">{v(ind?.criticosOuZerados)}</span>
          <span className="ind-rot">críticos ou zerados</span>
        </Link>
      </li>
      <li className="ind ind-pendente">
        <Link to="/aprovacoes">
          <span className="ind-num">{v(ind?.aguardandoAprovacao)}</span>
          <span className="ind-rot">aguardando aprovação</span>
        </Link>
      </li>
    </ul>
  );
}
