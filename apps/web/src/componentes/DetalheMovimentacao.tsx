import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Info, TriangleAlert, Undo2, X } from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { useSessao } from "../sessao";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { FotoItem } from "./FotoItem";
import { avisarNivel } from "../avisos";
import { MarcaPedido, rotaAlmox, valeu } from "./HistoricoItem";
import type { FichaItem, LinhaHistorico, Movimentacao, RespostaSaldo, TipoMovimentacao } from "../tipos";
import { formatarDataHora } from "../util/formato";

/*
 * Detalhe de uma movimentação do histórico (todos os perfis) e estorno (Administrador, RN05).
 * O estorno desfaz a variação do lançamento sobre o saldo de AGORA; o original continua no
 * histórico, marcado como estornado. Painel lateral no computador, painel de baixo no celular.
 */

const MOTIVOS_RAPIDOS = ["Lançado no item errado", "Quantidade errada", "Lançado em duplicidade", "Peça não saiu"];
const MOTIVO_MAXIMO = 200;

const NOME: Record<TipoMovimentacao, { de: string; titulo: string; feito: string }> = {
  SAIDA: { de: "a saída", titulo: "Estornar saída", feito: "Saída estornada" },
  ENTRADA: { de: "a entrada", titulo: "Estornar entrada", feito: "Entrada estornada" },
  INVENTARIO: { de: "o inventário", titulo: "Estornar inventário", feito: "Inventário estornado" },
  TRANSFERENCIA: { de: "a transferência", titulo: "Estornar transferência", feito: "Transferência estornada" },
  ESTORNO: { de: "o estorno", titulo: "Estorno", feito: "" },
};

const pecas = (n: number) => `${n} ${n === 1 ? "peça" : "peças"}`;

function descricao(m: Movimentacao): string {
  const d = m.saldoPosterior - m.saldoAnterior;
  switch (m.tipo) {
    case "SAIDA": return `Saída de ${pecas(m.quantidade)}`;
    case "ENTRADA": return `Entrada de ${pecas(m.quantidade)}`;
    case "INVENTARIO":
      return valeu(m)
        ? `Contagem de ${pecas(m.quantidade)} (${d === 0 ? "sem diferença" : `dif. ${d > 0 ? "+" : "−"}${Math.abs(d)}`})`
        : `Contagem de ${pecas(m.quantidade)}`;
    case "TRANSFERENCIA": return `Transferência de ${pecas(m.quantidade)}`;
    case "ESTORNO": return m.almoxarifadoDestino ? `Estorno: ${pecas(m.quantidade)} de volta` : `Estorno: ${d > 0 ? "+" : "−"}${pecas(Math.abs(d))}`;
  }
}

/** Por que não dá para estornar (ou null). Mesmas regras da API, para não oferecer o que ela recusaria. */
function impedimento(m: Movimentacao): string | null {
  if (m.tipo === "ESTORNO") return "Um estorno não pode ser estornado.";
  if (m.situacao === "pendente") return "Pedido aguardando aprovação: não alterou o saldo. Para desfazer, rejeite na aba Aprovações.";
  if (m.situacao === "rejeitada") return "Pedido rejeitado: não alterou o saldo, não há o que estornar.";
  if (m.estornada) return "Este lançamento já foi estornado.";
  if (m.saldoPosterior === m.saldoAnterior) return "Este inventário não mudou o saldo: não há o que estornar.";
  return null;
}

export function DetalheMovimentacao({ m, aoFechar, aoEstornar }: {
  m: LinhaHistorico;
  aoFechar: () => void;
  aoEstornar: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { pode } = useSessao();
  const [estornando, setEstornando] = useState(false);
  const titulo = estornando ? NOME[m.tipo].titulo : "Movimentação";
  const idTitulo = useId();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const fechar = () => ref.current?.close();
  const podeEstornar = pode("ADMIN") && !impedimento(m);

  return (
    <dialog ref={ref} className="painel-mov" aria-labelledby={idTitulo} onClose={aoFechar}
      onClick={(e) => e.target === ref.current && fechar()}>
      <div className="painel-mov-topo">
        <h2 id={idTitulo}>{titulo}</h2>
        <button type="button" className="painel-fechar" aria-label="Fechar" onClick={fechar}><X size={22} aria-hidden /></button>
      </div>

      {estornando ? (
        <FormEstorno m={m} aoCancelar={() => setEstornando(false)} aoConcluir={() => { aoEstornar(); fechar(); }} />
      ) : (
        <>
          <div className="painel-mov-corpo">
            <Original m={m} completo />
            {m.estornada && (
              <p className="mov-nota"><Undo2 size={18} aria-hidden /> Lançamento estornado: o saldo já foi corrigido por um estorno.</p>
            )}
            {pode("ADMIN") && !podeEstornar && m.tipo !== "ESTORNO" && !m.estornada && (
              <p className="mov-nota"><Info size={18} aria-hidden /> {impedimento(m)}</p>
            )}
          </div>
          <div className="painel-mov-rodape">
            <Link className="btn-ler sec" to={`/itens/${m.item.codigo}`}>Abrir ficha do item</Link>
            {podeEstornar && (
              <button type="button" className="btn-ler escuro" onClick={() => setEstornando(true)}>
                <Undo2 size={20} aria-hidden /> Estornar…
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

function Original({ m, completo }: { m: LinhaHistorico; completo?: boolean }) {
  const destino = [m.estacao, m.os].filter(Boolean).join(" · ");
  return (
    <div className="mov-original">
      <Link to={`/itens/${m.item.codigo}`} className="mov-original-item">
        <FotoItem src={m.item.foto} className="mov-original-foto" />
        <span><b>{m.item.nome}</b><span className="cod">{m.item.codigo}</span></span>
      </Link>
      <dl>
        <dt>Lançamento</dt><dd>{descricao(m)}</dd>
        <dt>Quando</dt><dd>{formatarDataHora(m.dataHora)} · {m.usuario.nome}</dd>
        <dt>{m.almoxarifadoDestino ? "De → para" : "Almoxarifado"}</dt><dd>{rotaAlmox(m)}</dd>
        {m.situacao && (
          <>
            <dt>Aprovação</dt>
            <dd>
              <MarcaPedido m={m} comMotivo />
              {m.aprovacao && <small className="mov-decisao"> {formatarDataHora(m.aprovacao.dataHora)} · {m.aprovacao.usuario.nome}</small>}
            </dd>
          </>
        )}
        {destino && <><dt>{m.tipo === "ENTRADA" ? "Origem" : "Destino"}</dt><dd>{destino}</dd></>}
        <dt>Motivo</dt><dd>{m.motivo}</dd>
        {completo && m.observacao && <><dt>Observação</dt><dd>{m.observacao}</dd></>}
        {completo && valeu(m) && (
          <><dt>Saldo{m.almoxarifadoDestino ? " (origem)" : ""}</dt><dd className="mov-saldo">{m.saldoAnterior} → <b>{m.saldoPosterior}</b></dd></>
        )}
      </dl>
    </div>
  );
}

function FormEstorno({ m, aoCancelar, aoConcluir }: { m: LinhaHistorico; aoCancelar: () => void; aoConcluir: () => void }) {
  const avisar = useAvisar();
  const [ficha, setFicha] = useState<FichaItem | null>(null);
  const [erroFicha, setErroFicha] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const idMotivo = useId();

  // Saldo de agora: o estorno vale sobre ele, não sobre o saldo da época do lançamento.
  useEffect(() => {
    api<FichaItem>(`/itens/${m.item.codigo}`).then(setFicha, (e) => setErroFicha(e instanceof Error ? e.message : "Erro ao carregar o item."));
  }, [m.item.codigo]);

  // O estorno vale sobre o saldo de agora do almoxarifado do lançamento (e do destino, na transferência).
  const variacao = m.saldoPosterior - m.saldoAnterior;
  const saldoDe = (id: string) => ficha?.item.saldosPorAlmoxarifado.find((l) => l.almoxarifadoId === id)?.saldo ?? 0;
  const saldoAtual = ficha ? saldoDe(m.almoxarifado.id) : null;
  const depois = saldoAtual === null ? null : saldoAtual - variacao;
  const saldoDestino = ficha && m.almoxarifadoDestino ? saldoDe(m.almoxarifadoDestino.id) : null;
  const destinoNegativo = saldoDestino !== null && saldoDestino < m.quantidade;
  const negativo = (depois !== null && depois < 0) || destinoNegativo;
  const inativo = ficha ? !ficha.item.ativo : false;
  const bloqueado = negativo || inativo || !!erroFicha;

  async function confirmar(ev: FormEvent) {
    ev.preventDefault();
    const texto = motivo.trim();
    if (texto.length < 3) {
      setErro("Escreva por que o lançamento está sendo estornado.");
      campo.current?.focus();
      return;
    }
    setEnviando(true);
    try {
      const r = await api<RespostaSaldo>(`/movimentacoes/${m.id}/estorno`, { method: "POST", body: JSON.stringify({ motivo: texto }) });
      avisarEstoqueMudou();
      avisar({ tipo: "sucesso", titulo: NOME[m.tipo].feito, texto: `${m.item.nome} · saldo total agora ${r.saldo}` });
      if (ficha) avisarNivel(avisar, r.alerta, { ...ficha.item, nome: m.item.nome }, r.saldo);
      aoConcluir();
    } catch (e) {
      setErro(e instanceof ErroApi && e.status !== 400 ? e.message : e instanceof ErroApi ? (Object.values((e.dados as { campos?: Record<string, string> })?.campos ?? {})[0] ?? e.message) : "Erro inesperado. Tente de novo.");
      setEnviando(false);
    }
  }

  const efeito = variacao > 0 ? `tira ${pecas(variacao)}` : `devolve ${pecas(-variacao)}`;

  return (
    <form className="painel-mov-form" onSubmit={confirmar} noValidate>
      <div className="painel-mov-corpo">
        <Original m={m} />

        {erroFicha ? (
          <p className="mov-alerta" role="alert"><TriangleAlert size={20} aria-hidden /> Não foi possível ler o saldo atual: {erroFicha}</p>
        ) : inativo ? (
          <p className="mov-alerta" role="alert">
            <TriangleAlert size={20} aria-hidden />
            <span>Item fora de uso: não aceita estorno. <Link to={`/cadastro/${m.item.codigo}`}>Volte a usar o item</Link> no cadastro antes.</span>
          </p>
        ) : destinoNegativo ? (
          <p className="mov-alerta" role="alert">
            <TriangleAlert size={20} aria-hidden />
            <span>O estorno devolveria {pecas(m.quantidade)} de {m.almoxarifadoDestino!.nome}, mas lá há só <b>{saldoDestino}</b>. Confira a prateleira e faça um inventário.</span>
          </p>
        ) : negativo ? (
          <p className="mov-alerta" role="alert">
            <TriangleAlert size={20} aria-hidden />
            <span>O estorno deixaria o saldo negativo{m.almoxarifadoDestino || ficha!.item.saldosPorAlmoxarifado.length > 1 ? ` em ${m.almoxarifado.nome}` : ""}: há <b>{saldoAtual}</b> no sistema e ele {efeito}. Confira a prateleira e faça um inventário.</span>
          </p>
        ) : (
          <div className="mov-efeito" aria-live="polite">
            {depois === null ? (
              <span className="mov-efeito-carregando">Lendo o saldo atual…</span>
            ) : (
              <>
                <span className="mov-efeito-num" aria-label={`Saldo de ${saldoAtual} para ${depois}`}>
                  {saldoAtual} <span aria-hidden>→</span> {depois}
                </span>
                <p>
                  {m.almoxarifadoDestino
                    ? <>O estorno devolve {pecas(m.quantidade)} de {m.almoxarifadoDestino.nome} para {m.almoxarifado.nome}.</>
                    : <>O estorno {efeito} do saldo atual{ficha!.item.saldosPorAlmoxarifado.length > 1 ? ` de ${m.almoxarifado.nome}` : ""}.</>}{" "}
                  {m.tipo === "SAIDA" ? "A saída" : m.tipo === "ENTRADA" ? "A entrada" : m.tipo === "TRANSFERENCIA" ? "A transferência" : "O inventário"} continua no histórico, marcad{m.tipo === "INVENTARIO" ? "o" : "a"} como estornad{m.tipo === "INVENTARIO" ? "o" : "a"}.
                </p>
              </>
            )}
          </div>
        )}

        {!bloqueado && <div className="campo">
          <label htmlFor={idMotivo}>Por que estornar? <small>obrigatório</small></label>
          <textarea id={idMotivo} ref={campo} className="inp" rows={3} maxLength={MOTIVO_MAXIMO} value={motivo}
            placeholder="Ex.: lançado no item errado" aria-invalid={!!erro && motivo.trim().length < 3}
            aria-describedby={erro ? `${idMotivo}-erro` : undefined}
            onChange={(e) => { setMotivo(e.target.value); setErro(null); }} />
          <div className="chips mov-sugestoes" role="group" aria-label="Motivos comuns">
            {MOTIVOS_RAPIDOS.map((t) => (
              <button key={t} type="button" className="chip" aria-pressed={motivo === t} onClick={() => { setMotivo(t); setErro(null); }}>{t}</button>
            ))}
          </div>
          {erro && <p className="erro-campo" id={`${idMotivo}-erro`} role="alert">{erro}</p>}
        </div>}

        {!bloqueado && <p className="mov-nota"><Info size={18} aria-hidden /> O estorno não pode ser desfeito. Se a quantidade estava errada, estorne e lance de novo com o valor certo.</p>}
        {erro && bloqueado && <p className="erro-campo" role="alert">{erro}</p>}
      </div>
      <div className="painel-mov-rodape">
        <button type="button" className="btn-ler sec" onClick={aoCancelar} disabled={enviando}>Voltar</button>
        <button type="submit" className="btn-ler escuro" disabled={enviando || bloqueado || depois === null}>
          <Undo2 size={20} aria-hidden /> {enviando ? "Estornando…" : NOME[m.tipo].titulo}
        </button>
      </div>
    </form>
  );
}

