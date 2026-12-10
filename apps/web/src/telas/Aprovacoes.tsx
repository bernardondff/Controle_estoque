import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Check, ClipboardCheck, Hourglass, RefreshCw, TriangleAlert, X } from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { Tipo } from "../componentes/HistoricoItem";
import type { PedidoNaFila, RespostaSaldo } from "../tipos";
import { formatarHora, formatarSoData } from "../util/formato";

/*
 * Aba Aprovações (atualização Storeroom): fila de pedidos pendentes, do mais antigo para o mais
 * novo. O Administrador aprova ou rejeita (com motivo); os demais perfis veem "Aguardando".
 */

const TITULO_ALERTA = { zerado: "Estoque zerado", critico: "Estoque crítico", repor: "Ponto de reposição" } as const;

const MOTIVOS_RAPIDOS = ["Sem OS aberta", "Quantidade acima do necessário", "Peça reservada para outra equipe", "Contagem a refazer"];

/** Quanto o pedido pode usar: o disponível de agora mais a reserva dele mesmo (RN14). */
const paraEste = (p: PedidoNaFila) => p.disponivel + p.quantidade;
const cabe = (p: PedidoNaFila) => p.tipo === "INVENTARIO" || p.quantidade <= paraEste(p);

export function Aprovacoes() {
  const { pode } = useSessao();
  const { dados, erro, carregando, recarregar } = useConsulta<PedidoNaFila[]>("/aprovacoes/pendentes");
  const admin = pode("ADMIN");

  return (
    <>
      <div className="tela-topo-linha">
        <h1 className="tela-titulo">Aprovações</h1>
        {dados && dados.length > 0 && (
          <span className="estoque-conta">{dados.length} {dados.length === 1 ? "pedido aguardando" : "pedidos aguardando"}</span>
        )}
      </div>
      <p className="tela-sub">
        Saídas e transferências de itens marcados e inventários feitos por Operador esperam aqui a decisão do Administrador.
        Enquanto aguardam, saídas e transferências reservam a quantidade no almoxarifado de origem.
      </p>

      {erro && dados && <p className="aviso-atualizacao" role="status">Sem atualização: {erro}</p>}

      {carregando && !dados ? (
        <p className="hist-carregando" role="status">Carregando pedidos…</p>
      ) : erro && !dados ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar os pedidos">
          {erro}{" "}
          <button type="button" className="link" onClick={() => void recarregar()}>Tentar de novo</button>
        </EstadoVazio>
      ) : !dados?.length ? (
        <EstadoVazio icone={ClipboardCheck} titulo="Nenhum pedido aguardando aprovação">
          Os pedidos decididos ficam no <Link to="/movimentacoes?periodo=30d&situacao=aprovada">histórico de movimentações</Link>.
        </EstadoVazio>
      ) : (
        <ul className="fila-aprov">
          {dados.map((p) => <Pedido key={p.id} p={p} admin={admin} />)}
        </ul>
      )}
    </>
  );
}

function Pedido({ p, admin }: { p: PedidoNaFila; admin: boolean }) {
  const avisar = useAvisar();
  const [rejeitando, setRejeitando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const comporta = cabe(p);

  async function aprovar() {
    setEnviando(true);
    try {
      const r = await api<RespostaSaldo>(`/movimentacoes/${p.id}/aprovar`, { method: "POST" });
      avisar({ tipo: "sucesso", titulo: "Pedido aprovado", texto: `${descricaoCurta(p)} · ${p.item.nome} · saldo total agora ${r.saldo}` });
      if (r.alerta) avisar({ tipo: r.alerta, titulo: TITULO_ALERTA[r.alerta], texto: `${p.item.nome} está com ${r.saldo} no total. Providencie reposição.` });
      avisarEstoqueMudou();
    } catch (e) {
      avisar({ tipo: "erro", titulo: "Não foi aprovado", texto: e instanceof Error ? e.message : "Erro inesperado." });
      avisarEstoqueMudou();
      setEnviando(false);
    }
  }

  return (
    <li className="pedido">
      <div className="pedido-quando">
        <span className="suave">Pedido em</span>
        <b>{formatarSoData(p.dataHora)}</b> {formatarHora(p.dataHora)}
        <span className="pedido-quem">{p.usuario.nome}</span>
      </div>

      <Link to={`/itens/${p.item.codigo}`} className="pedido-item">
        <FotoItem src={p.item.foto} className="mini" />
        <span>
          <b>{p.item.nome}</b>
          <span className="cod">{p.item.codigo}</span>
          <span className="pedido-almox">{p.almoxarifado.nome}</span>
        </span>
      </Link>

      <div className="pedido-o-que">
        <span><Tipo m={p} /> <b className="pedido-qtd">{p.tipo === "INVENTARIO" ? `contagem ${p.quantidade}` : `${p.quantidade} un.`}</b></span>
        <small className={comporta ? "suave" : "pedido-falta"}>
          {p.tipo === "INVENTARIO"
            ? `saldo atual ${p.saldoAtual} · diferença ${sinal(p.quantidade - p.saldoAtual)}`
            : `saldo ${p.saldoAtual} · disponível para este pedido ${paraEste(p)}`}
        </small>
      </div>

      <div className="pedido-destino">
        {p.tipo === "TRANSFERENCIA" ? (
          <><span className="suave">Para</span> {p.almoxarifadoDestino?.nome}</>
        ) : p.tipo === "SAIDA" ? (
          <><span className="suave">{p.estacao}</span> {p.os}</>
        ) : (
          <span className="suave">—</span>
        )}
        <small className="suave">{p.motivo}{p.observacao ? ` · ${p.observacao}` : ""}</small>
      </div>

      <div className="pedido-decisao">
        {!admin ? (
          <span className="marca-pedido mp-pendente"><Hourglass size={14} aria-hidden /> Aguardando</span>
        ) : rejeitando ? null : (
          <>
            {!comporta && (
              <p className="pedido-aviso" role="note">
                <TriangleAlert size={16} aria-hidden /> Não cabe no disponível. Rejeite ou faça um inventário antes.
              </p>
            )}
            <div className="pedido-botoes">
              <button type="button" className="btn-ler sec" onClick={() => setRejeitando(true)} disabled={enviando}>
                <X size={18} aria-hidden /> Rejeitar
              </button>
              <button type="button" className="btn-ler prim" onClick={() => void aprovar()} disabled={enviando || !comporta}
                aria-label={`Aprovar ${descricaoCurta(p)} de ${p.item.nome}`}>
                <Check size={18} aria-hidden /> {enviando ? "Aprovando…" : "Aprovar"}
              </button>
            </div>
          </>
        )}
      </div>

      {admin && rejeitando && <FormRejeicao p={p} aoCancelar={() => setRejeitando(false)} />}
    </li>
  );
}

function FormRejeicao({ p, aoCancelar }: { p: PedidoNaFila; aoCancelar: () => void }) {
  const avisar = useAvisar();
  const id = useId();
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function rejeitar(ev: FormEvent) {
    ev.preventDefault();
    if (motivo.trim().length < 3) {
      setErro("Escreva por que o pedido foi rejeitado.");
      document.getElementById(id)?.focus();
      return;
    }
    setEnviando(true);
    try {
      await api(`/movimentacoes/${p.id}/rejeitar`, { method: "POST", body: JSON.stringify({ motivo: motivo.trim() }) });
      avisar({ tipo: "sucesso", titulo: "Pedido rejeitado", texto: `${descricaoCurta(p)} · ${p.item.nome}. A reserva foi liberada.` });
      avisarEstoqueMudou();
    } catch (e) {
      const campos = e instanceof ErroApi ? (e.dados as { campos?: Record<string, string> })?.campos : undefined;
      setErro(campos?.motivo ?? (e instanceof Error ? e.message : "Erro inesperado."));
      setEnviando(false);
    }
  }

  return (
    <form className="pedido-rejeicao" onSubmit={rejeitar} noValidate>
      <label htmlFor={id}>Motivo da rejeição <small>obrigatório</small></label>
      <textarea id={id} className="inp" rows={2} maxLength={200} value={motivo} autoFocus
        aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined}
        onChange={(e) => { setMotivo(e.target.value); setErro(null); }} />
      <div className="chips mov-sugestoes" role="group" aria-label="Motivos comuns">
        {MOTIVOS_RAPIDOS.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={motivo === t} onClick={() => { setMotivo(t); setErro(null); }}>{t}</button>
        ))}
      </div>
      {erro && <p className="erro-campo" id={`${id}-erro`} role="alert">{erro}</p>}
      <div className="pedido-botoes">
        <button type="button" className="btn-ler sec" onClick={aoCancelar} disabled={enviando}>Voltar</button>
        <button type="submit" className="btn-ler escuro" disabled={enviando}>
          <X size={18} aria-hidden /> {enviando ? "Rejeitando…" : "Confirmar rejeição"}
        </button>
      </div>
    </form>
  );
}

function descricaoCurta(p: PedidoNaFila): string {
  switch (p.tipo) {
    case "SAIDA": return `Saída de ${p.quantidade}`;
    case "TRANSFERENCIA": return `Transferência de ${p.quantidade}`;
    case "INVENTARIO": return `Inventário (contagem ${p.quantidade})`;
    default: return `${p.quantidade} un.`;
  }
}

function sinal(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "±0";
}
