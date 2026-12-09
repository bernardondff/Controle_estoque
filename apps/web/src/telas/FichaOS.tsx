import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, CircleCheck, ClipboardX, History, Play, RotateCcw, ScanLine, Wrench } from "lucide-react";
import { api } from "../api";
import { useAvisar } from "../avisos";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { useConsulta } from "../hooks/useConsulta";
import { paraOSAtiva, ROTULO_STATUS, useOSAtiva } from "../osAtiva";
import { useSessao } from "../sessao";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { MarcaPrioridade, PilulaStatusOS } from "../componentes/ListaOS";
import { Tipo } from "../componentes/HistoricoItem";
import type { FichaOS as Ficha, StatusOS } from "../tipos";
import { formatarDataCurta, formatarDataHora } from "../util/formato";

export function FichaOS() {
  const { numero = "" } = useParams();
  const { pode } = useSessao();
  const { osAtiva, usarOS } = useOSAtiva();
  const avisar = useAvisar();
  const navegar = useNavigate();
  const [mudando, setMudando] = useState(false);
  const { dados, erro, status, carregando, recarregar } = useConsulta<Ficha>(`/os/${encodeURIComponent(numero)}`);

  if (carregando && !dados) return <p className="os-carregando">Carregando OS…</p>;
  if (status === 404) {
    return (
      <EstadoVazio icone={ClipboardX} titulo="OS não encontrada">
        A {numero} não está cadastrada. <Link to="/os">Ver as ordens de serviço</Link>.
      </EstadoVazio>
    );
  }
  if (!dados) return <p className="os-erro" role="alert">{erro ?? "Não foi possível carregar a OS."}</p>;

  const { os, movimentacoes } = dados;
  const emUso = osAtiva?.numero === os.numero;
  const operador = pode("OPERADOR");

  async function mudarStatus(novo: StatusOS) {
    setMudando(true);
    try {
      await api(`/os/${encodeURIComponent(os.numero)}`, { method: "PATCH", body: JSON.stringify({ status: novo }) });
      avisar({ tipo: "sucesso", titulo: `OS ${ROTULO_STATUS[novo].toLowerCase()}`, texto: `${os.numero} · ${os.titulo}` });
      if (novo === "CONCLUIDA" && emUso) usarOS(null);
      await recarregar();
      avisarEstoqueMudou(); // atualiza a barra de OS
    } catch (e) {
      avisar({ tipo: "erro", titulo: "Status não alterado", texto: e instanceof Error ? e.message : undefined });
    } finally {
      setMudando(false);
    }
  }

  function retirarPecas() {
    usarOS(paraOSAtiva(os));
    if (os.status === "ABERTA") void mudarStatus("EM_ANDAMENTO");
    navegar("/ler");
  }

  return (
    <article className="ficha-os">
      <Link to="/os" className="voltar"><ArrowLeft size={18} aria-hidden />Ordens de serviço</Link>

      <header className="ficha-os-topo">
        <div>
          <p className="ficha-os-num">
            {os.numero}
            <PilulaStatusOS status={os.status} />
            <MarcaPrioridade prioridade={os.prioridade} />
          </p>
          <h1 className="tela-titulo">{os.titulo}</h1>
          <p className="ficha-os-estacao">{os.estacao}</p>
        </div>

        {operador && (
          <div className="ficha-os-acoes">
            {os.status !== "CONCLUIDA" && (
              emUso ? (
                <Link to="/ler" className="btn-ler prim"><ScanLine size={20} aria-hidden />Ler próxima peça</Link>
              ) : (
                <button type="button" className="btn-ler prim" onClick={retirarPecas} disabled={mudando}>
                  <Wrench size={20} aria-hidden />Retirar peças para esta OS
                </button>
              )
            )}
            {os.status === "ABERTA" && (
              <button type="button" className="btn-ler sec" onClick={() => void mudarStatus("EM_ANDAMENTO")} disabled={mudando}>
                <Play size={18} aria-hidden />Iniciar atendimento
              </button>
            )}
            {os.status !== "CONCLUIDA" && (
              <button type="button" className="btn-ler sec" onClick={() => void mudarStatus("CONCLUIDA")} disabled={mudando}>
                <CircleCheck size={18} aria-hidden />Concluir OS
              </button>
            )}
            {os.status === "CONCLUIDA" && (
              <button type="button" className="btn-ler sec" onClick={() => void mudarStatus("EM_ANDAMENTO")} disabled={mudando}>
                <RotateCcw size={18} aria-hidden />Reabrir
              </button>
            )}
          </div>
        )}
      </header>

      {emUso && (
        <p className="ficha-os-uso">
          <Wrench size={18} aria-hidden />
          <span>As saídas registradas agora já vêm com esta OS, a estação e o motivo preenchidos.</span>
          <button type="button" className="link" onClick={() => usarOS(null)}>Parar de usar</button>
        </p>
      )}

      <dl className="ficha-os-dados">
        <div><dt>Tipo de serviço</dt><dd>{os.motivo}</dd></div>
        <div><dt>Prioridade</dt><dd><MarcaPrioridade prioridade={os.prioridade} sempre /></dd></div>
        <div><dt>Aberta em</dt><dd>{formatarDataHora(os.abertaEm)}</dd></div>
        {os.concluidaEm && <div><dt>Concluída em</dt><dd>{formatarDataHora(os.concluidaEm)}</dd></div>}
        <div><dt>Aberta por</dt><dd>{os.responsavel?.nome ?? "—"}</dd></div>
        <div><dt>Peças retiradas</dt><dd className="ficha-os-pecas">{os.pecas}</dd></div>
      </dl>
      {os.descricao && <p className="ficha-os-desc">{os.descricao}</p>}

      <section className="ficha-os-mov" aria-labelledby="titulo-pecas">
        <div className="ficha-os-mov-topo">
          <h2 id="titulo-pecas">Peças desta OS</h2>
          {movimentacoes.length > 0 && (
            <Link to={`/movimentacoes?os=${encodeURIComponent(os.numero)}&periodo=tudo`} className="link">
              <History size={16} aria-hidden />Ver no histórico
            </Link>
          )}
        </div>
        {movimentacoes.length === 0 ? (
          <p className="os-sem-pecas">
            Nenhuma peça retirada para esta OS ainda.
            {operador && os.status !== "CONCLUIDA" && " Use “Retirar peças para esta OS” e leia o código de cada peça."}
          </p>
        ) : (
          <ul className="os-pecas-lista">
            {movimentacoes.map((m) => (
              <li key={m.id} className={m.estornada ? "estornada" : undefined}>
                <Link to={`/itens/${m.item.codigo}`} className="hist-item">
                  <FotoItem src={m.item.foto} className="mini" />
                  <span>
                    <b>{m.item.nome}</b>
                    <span className="cod">{m.item.codigo}</span>
                  </span>
                </Link>
                <span className="os-peca-tipo"><Tipo m={m} />{m.estornada && <span className="marca-estornada">estornada</span>}</span>
                <span className="hist-qtd">{m.quantidade}</span>
                <span className="os-peca-quem">
                  {formatarDataCurta(m.dataHora)}
                  <small>{m.usuario.nome}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
}
