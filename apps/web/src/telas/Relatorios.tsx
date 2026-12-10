import { Link } from "react-router";
import { BarChart3, RefreshCw, ShoppingCart } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { PilulaSituacao } from "../componentes/PilulaSituacao";
import type { LinhaConsumo, LinhaSugestao, MovimentoMes } from "../tipos";

/*
 * Relatórios (RF24, RF25). Barras em HTML/CSS com largura em %, sem biblioteca de gráficos.
 * Cada barra traz o número escrito ao lado (o laranja não tem contraste 3:1 no branco, então
 * a cor nunca é a única leitura) e cada gráfico tem a tabela equivalente para leitor de tela.
 */

export function Relatorios() {
  return (
    <>
      <h1 className="tela-titulo">Relatórios</h1>
      <p className="tela-sub">Contam só movimentações que valeram: pedidos aguardando ou rejeitados e lançamentos estornados ficam de fora.</p>
      <div className="relatorios">
        <SugestaoCompra />
        <MovimentoMensal />
        <Ranking titulo="Itens mais consumidos" sub="saídas nos últimos 90 dias" por="item" />
        <Ranking titulo="Consumo por estação" sub="saídas nos últimos 90 dias" por="estacao" />
      </div>
    </>
  );
}

function Estado<T>({ c, vazio, children }: {
  c: { dados: T[] | null; erro: string | null; carregando: boolean; recarregar: () => void };
  vazio: string;
  children: (dados: T[]) => React.ReactNode;
}) {
  if (c.carregando && !c.dados) return <p className="hist-carregando" role="status">Carregando…</p>;
  if (c.erro && !c.dados) {
    return (
      <p className="rel-erro" role="alert">
        Não foi possível carregar: {c.erro}{" "}
        <button type="button" className="link" onClick={() => void c.recarregar()}>Tentar de novo</button>
      </p>
    );
  }
  if (!c.dados?.length) return <p className="rel-vazio">{vazio}</p>;
  return <>{children(c.dados)}</>;
}

/* ---------------- Sugestão de compra (RN18) ---------------- */

function SugestaoCompra() {
  const c = useConsulta<LinhaSugestao[]>("/relatorios/sugestao-compra", 30000);
  const nivel = (n: number) => (n > 0 ? n : "—");
  return (
    <section className="rel-bloco rel-largo" aria-labelledby="rel-sug">
      <h2 id="rel-sug"><ShoppingCart size={20} aria-hidden /> Sugestão de compra <small>itens no ponto de reposição, críticos ou zerados</small></h2>
      {c.erro && !c.dados ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar">
          {c.erro} <button type="button" className="link" onClick={() => void c.recarregar()}>Tentar de novo</button>
        </EstadoVazio>
      ) : (
        <Estado c={c} vazio="Nenhum item precisa de compra: todos estão acima do ponto de reposição e do mínimo.">
          {(linhas) => (
            <div className="tabela-moldura">
              <table className="tabela rel-tabela">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col" className="num">Saldo</th>
                    <th scope="col" className="num">Mín. / repor / máx.</th>
                    <th scope="col" className="num">Saídas 90 dias</th>
                    <th scope="col" className="num">Comprar</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.codigo}>
                      <td>
                        <Link to={`/itens/${l.codigo}`} className="hist-item">
                          <FotoItem src={l.foto} className="mini" />
                          <span>
                            <b>{l.nome}</b>
                            <span className="cod">{l.codigo}</span>
                            <PilulaSituacao situacao={l.situacao} />
                          </span>
                        </Link>
                      </td>
                      <td className="num t-saldo">{l.saldo}</td>
                      <td className="num suave nowrap">{nivel(l.estoqueMinimo)} / {nivel(l.pontoReposicao)} / {nivel(l.estoqueMaximo)}</td>
                      <td className="num">{l.saidas90}</td>
                      <td className="num">
                        {l.comprar === null ? (
                          <Link to={`/cadastro/${l.codigo}`} className="rel-defina">defina o máximo</Link>
                        ) : (
                          <b className="rel-comprar">{l.comprar} un.</b>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Estado>
      )}
    </section>
  );
}

/* ---------------- Entradas × saídas por mês ---------------- */

function MovimentoMensal() {
  const c = useConsulta<MovimentoMes[]>("/relatorios/movimento-mensal?meses=6", 30000);
  return (
    <section className="rel-bloco" aria-labelledby="rel-mes">
      <h2 id="rel-mes"><BarChart3 size={20} aria-hidden /> Entradas × saídas por mês <small>últimos 6 meses, em unidades</small></h2>
      <Estado c={c} vazio="Sem movimentações nos últimos 6 meses.">
        {(meses) => {
          const max = Math.max(1, ...meses.flatMap((m) => [m.entradas, m.saidas]));
          return (
            <>
              <ul className="legenda" aria-hidden>
                <li><span className="amostra a-entrada" /> Entradas</li>
                <li><span className="amostra a-saida" /> Saídas</li>
              </ul>
              <div className="barras barras-pares" aria-hidden>
                {meses.map((m) => (
                  <div key={m.mes} className="barra-grupo">
                    <span className="barra-rotulo">{m.rotulo}</span>
                    <div className="barra-par">
                      <Barra valor={m.entradas} max={max} classe="b-entrada" dica={`${m.rotulo}: ${m.entradas} entradas`} />
                      <Barra valor={m.saidas} max={max} classe="b-saida" dica={`${m.rotulo}: ${m.saidas} saídas`} />
                    </div>
                  </div>
                ))}
              </div>
              <table className="sr-only">
                <caption>Entradas e saídas por mês</caption>
                <thead><tr><th scope="col">Mês</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr></thead>
                <tbody>{meses.map((m) => <tr key={m.mes}><th scope="row">{m.rotulo}</th><td>{m.entradas}</td><td>{m.saidas}</td></tr>)}</tbody>
              </table>
            </>
          );
        }}
      </Estado>
    </section>
  );
}

/* ---------------- Rankings (top 8, 90 dias) ---------------- */

function Ranking({ titulo, sub, por }: { titulo: string; sub: string; por: "item" | "estacao" }) {
  const c = useConsulta<LinhaConsumo[]>(`/relatorios/consumo?dias=90&por=${por}&limite=8`, 30000);
  return (
    <section className="rel-bloco" aria-labelledby={`rel-${por}`}>
      <h2 id={`rel-${por}`}><BarChart3 size={20} aria-hidden /> {titulo} <small>{sub}</small></h2>
      <Estado c={c} vazio="Nenhuma saída nos últimos 90 dias.">
        {(linhas) => {
          const max = Math.max(1, ...linhas.map((l) => l.quantidade));
          return (
            <>
              <ol className="barras barras-ranking" aria-hidden>
                {linhas.map((l) => (
                  <li key={l.chave} className="barra-grupo">
                    <span className="barra-rotulo" title={l.detalhe ? `${l.rotulo} · ${l.detalhe}` : l.rotulo}>
                      {por === "item" ? <Link to={`/itens/${l.chave}`} tabIndex={-1}>{l.rotulo}</Link> : l.rotulo}
                    </span>
                    <Barra valor={l.quantidade} max={max} classe="b-ranking" dica={`${l.rotulo}: ${l.quantidade} un.`} />
                  </li>
                ))}
              </ol>
              <table className="sr-only">
                <caption>{titulo}, {sub}</caption>
                <thead><tr><th scope="col">{por === "item" ? "Item" : "Estação"}</th><th scope="col">Unidades</th></tr></thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.chave}>
                      <th scope="row">{por === "item" ? <Link to={`/itens/${l.chave}`}>{l.rotulo} ({l.detalhe})</Link> : l.rotulo}</th>
                      <td>{l.quantidade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          );
        }}
      </Estado>
    </section>
  );
}

function Barra({ valor, max, classe, dica }: { valor: number; max: number; classe: string; dica: string }) {
  return (
    <div className="barra-linha" title={dica}>
      <span className={`barra ${classe}`} style={{ width: valor > 0 ? `max(4px, ${(valor / max) * 100}%)` : "0" }} />
      <span className="barra-valor">{valor}</span>
    </div>
  );
}
