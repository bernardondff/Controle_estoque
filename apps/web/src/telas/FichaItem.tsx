import { useEffect } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowLeft, ArchiveX, Database, History, PackageSearch, Pencil, RefreshCw } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { useOcultarBarraInferior } from "../barraInferior";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { Galeria } from "../componentes/Galeria";
import { PilulaAprovacao, PilulaSituacao } from "../componentes/PilulaSituacao";
import { FormMovimentacao } from "../componentes/FormMovimentacao";
import { HistoricoItem } from "../componentes/HistoricoItem";
import type { FichaItem as Ficha } from "../tipos";

export function FichaItem() {
  const { codigo = "" } = useParams();
  const { pode } = useSessao();
  const [params] = useSearchParams();
  const abrirInventario = params.get("acao") === "inventario";
  const consulta = useConsulta<Ficha>(`/itens/${encodeURIComponent(codigo)}`);
  const { erro, status, carregando, recarregar } = consulta;
  // RN09: nunca mostrar, nem por um instante, a ficha de outro item ao trocar de código.
  const dados = consulta.dados?.item.codigo === codigo.toUpperCase() ? consulta.dados : null;
  const naoEncontrado = status === 404;

  const item = dados?.item;
  const ehMnt = item?.categoria === "MNT";
  const podeMovimentar = !!item && !ehMnt && item.ativo && pode("OPERADOR");
  useOcultarBarraInferior(podeMovimentar);

  useEffect(() => {
    if (item) document.title = `${item.nome} · ${item.codigo}`;
    return () => { document.title = "Almoxarifado de Telemetria"; };
  }, [item]);

  if (!dados) {
    return (
      <div className="tela-ficha">
        <Voltar mnt={false} />
        {carregando || (consulta.dados && !erro) ? (
          <div className="ficha-carregando" aria-busy="true" aria-label="Carregando item" />
        ) : naoEncontrado ? (
          <EstadoVazio icone={PackageSearch} titulo={`Item ${codigo.toUpperCase()} não encontrado`}>
            Confira o código na etiqueta ou <Link to="/">busque pelo nome no Estoque</Link>.
          </EstadoVazio>
        ) : (
          <EstadoVazio icone={RefreshCw} titulo="Não foi possível abrir o item">
            {erro}{" "}
            <button type="button" className="link" onClick={() => void recarregar()}>Tentar de novo</button>
          </EstadoVazio>
        )}
      </div>
    );
  }

  const it = dados.item;
  return (
    <div className="tela-ficha">
      <div className="ficha-topo">
        <Voltar mnt={ehMnt} />
        {pode("ADMIN") && (
          <Link to={`/cadastro/${it.codigo}`} className="editar-cadastro">
            <Pencil size={18} aria-hidden /> Editar cadastro
          </Link>
        )}
      </div>
      {erro && <p className="aviso-atualizacao" role="status">Sem atualização: {erro}</p>}

      <div className="ficha">
        <Galeria fotos={it.fotos} nome={it.nome} />

        <div className="ficha-lado">
          <div className="ident">
            <h1>{it.nome}</h1>
            <div className="ident-linha">
              <span className="cod">{it.codigo}</span>
              {ehMnt && (
                <span className="cod">
                  · etiqueta MNT {it.etiquetaMnt ?? <span className="pendente">não cadastrada</span>}
                </span>
              )}
              {ehMnt ? <span className="pilula p-mnt">MNT · Oracle</span> : it.situacao && <PilulaSituacao situacao={it.situacao} />}
              {!ehMnt && it.exigeAprovacao && <PilulaAprovacao />}
            </div>
            <p className="desc">{it.descricao ?? <span className="pendente">Descrição com modelo ainda não cadastrada</span>}</p>
          </div>

          {!it.ativo && (
            <div className="faixa-info">
              <ArchiveX size={20} aria-hidden /> Item fora de uso. Não aceita novas movimentações.
            </div>
          )}

          {ehMnt ? (
            <div className="oracle">
              <h2><Database size={20} aria-hidden /> Controlado no Oracle</h2>
              <p>Este item não tem saldo nem movimentação neste sistema. Registre retiradas e devoluções no Oracle.</p>
            </div>
          ) : (
            <>
              <dl className="numeros">
                <div className="n-saldo">
                  <dt>{saldosVisiveis(it).length > 1 ? "Saldo total" : "Saldo"}</dt>
                  <dd>{it.saldoTotal}</dd>
                </div>
                <div>
                  <dt>Mínimo · repor · máximo</dt>
                  <dd className="n-niveis">
                    {it.estoqueMinimo || it.pontoReposicao || it.estoqueMaximo ? (
                      <>{nivel(it.estoqueMinimo)} · {nivel(it.pontoReposicao)} · {nivel(it.estoqueMaximo)}</>
                    ) : (
                      <span className="pendente">não definidos</span>
                    )}
                  </dd>
                </div>
                <div><dt>Local</dt><dd>{it.local ?? <span className="pendente">não definido</span>}</dd></div>
              </dl>
              {(saldosVisiveis(it).length > 1 || (it.reservadoTotal ?? 0) > 0) && (
                <ul className="saldos-locais" aria-label="Saldo por almoxarifado">
                  {saldosVisiveis(it).map((l) => (
                    <li key={l.almoxarifadoId}>
                      <span>{l.nome}{!l.ativo && <small> (desativado)</small>}</span>
                      <b>{l.saldo}</b>
                      {l.reservado > 0 && <small className="reservado">({l.reservado} reservado)</small>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {podeMovimentar && (
            <FormMovimentacao
              item={{
                codigo: it.codigo, nome: it.nome, foto: it.fotos[0]?.url ?? null, estoqueMinimo: it.estoqueMinimo,
                pontoReposicao: it.pontoReposicao, exigeAprovacao: it.exigeAprovacao, locais: it.saldosPorAlmoxarifado,
              }}
              tipoInicial={abrirInventario ? "INVENTARIO" : "SAIDA"}
            />
          )}
        </div>
      </div>

      {!ehMnt && (
        <section className="hist" aria-labelledby="hist-titulo">
          <h2 id="hist-titulo">
            Últimas movimentações
            {dados.movimentacoes.length > 0 && <Link to={`/movimentacoes?item=${it.codigo}`}>Ver histórico completo</Link>}
          </h2>
          {dados.movimentacoes.length > 0 ? (
            <HistoricoItem movimentacoes={dados.movimentacoes} />
          ) : (
            <EstadoVazio icone={History} titulo="Nenhuma movimentação ainda">
              O saldo deste item começa a contar a partir do inventário inicial.
            </EstadoVazio>
          )}
        </section>
      )}
    </div>
  );
}

function Voltar({ mnt }: { mnt: boolean }) {
  const navegar = useNavigate();
  const destino = mnt ? "/mnt" : "/";
  return (
    <a
      href={destino}
      className="voltar"
      onClick={(e) => {
        e.preventDefault();
        // Volta para a lista como estava (busca/filtro); se a ficha foi aberta direto, vai para a lista.
        if ((window.history.state?.idx ?? 0) > 0) navegar(-1);
        else navegar(destino);
      }}
    >
      <ArrowLeft size={20} aria-hidden />
      {mnt ? "Catálogo MNT" : "Estoque"}
    </a>
  );
}

const nivel = (n: number) => (n > 0 ? n : "—");

/** Almoxarifados que valem mostrar: com saldo ou reserva (os ativos vazios ficam só no formulário). */
const saldosVisiveis = (it: Ficha["item"]) => it.saldosPorAlmoxarifado.filter((l) => l.saldo !== 0 || l.reservado !== 0);
