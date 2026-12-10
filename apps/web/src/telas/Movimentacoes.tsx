import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ArrowLeftRight, ChevronRight, Download, RefreshCw, SearchX, SlidersHorizontal, X } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { ehTransferencia, MarcaPedido, rotaAlmox, TIPO, Tipo, valeu, variacao } from "../componentes/HistoricoItem";
import { useAlmoxarifados } from "../indicadores";
import { DetalheMovimentacao } from "../componentes/DetalheMovimentacao";
import type { Almoxarifado, LinhaHistorico, PaginaHistorico, SituacaoPedido, TipoMovimentacao } from "../tipos";
import { diaEmSaoPaulo, diaParaTexto, formatarHora, formatarSoData, rotuloDoDia, somarDias } from "../util/formato";

/*
 * Histórico de movimentações (etapa 6). Os filtros ficam no endereço da página, então o link
 * pode ser guardado ou enviado, e a ficha do item abre aqui já filtrada (?item=ALM000023).
 */

const POR_PAGINA = 50;

type Periodo = "hoje" | "7d" | "30d" | "tudo" | "datas";
const PERIODOS: { valor: Periodo; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7d", rotulo: "7 dias" },
  { valor: "30d", rotulo: "30 dias" },
  { valor: "tudo", rotulo: "Tudo" },
  { valor: "datas", rotulo: "Escolher datas" },
];
const TIPOS: TipoMovimentacao[] = ["SAIDA", "ENTRADA", "TRANSFERENCIA", "INVENTARIO", "ESTORNO"];
const SITUACOES: { valor: SituacaoPedido; rotulo: string }[] = [
  { valor: "pendente", rotulo: "Aguardando" },
  { valor: "aprovada", rotulo: "Aprovadas" },
  { valor: "rejeitada", rotulo: "Rejeitadas" },
];
const CAMPOS_TEXTO = ["item", "estacao", "os", "usuario"] as const;

interface Filtros {
  periodo: Periodo;
  de: string;
  ate: string;
  tipo: TipoMovimentacao | "";
  almoxarifado: string;
  situacao: SituacaoPedido | "";
  item: string;
  estacao: string;
  os: string;
  usuario: string;
}

function lerFiltros(p: URLSearchParams): Filtros {
  const periodo = PERIODOS.find((x) => x.valor === p.get("periodo"))?.valor ?? (p.get("item") ? "tudo" : "7d");
  const tipo = p.get("tipo") as TipoMovimentacao | null;
  return {
    periodo,
    de: p.get("de") ?? "",
    ate: p.get("ate") ?? "",
    tipo: tipo && TIPOS.includes(tipo) ? tipo : "",
    almoxarifado: p.get("almoxarifado") ?? "",
    situacao: SITUACOES.find((x) => x.valor === p.get("situacao"))?.valor ?? "",
    item: p.get("item") ?? "",
    estacao: p.get("estacao") ?? "",
    os: p.get("os") ?? "",
    usuario: p.get("usuario") ?? "",
  };
}

/** Datas (aaaa-mm-dd) que o período representa hoje. */
function intervalo(f: Filtros, hoje = diaEmSaoPaulo()): { de: string; ate: string } {
  switch (f.periodo) {
    case "hoje": return { de: hoje, ate: hoje };
    case "7d": return { de: somarDias(hoje, -6), ate: hoje };
    case "30d": return { de: somarDias(hoje, -29), ate: hoje };
    case "tudo": return { de: "", ate: "" };
    case "datas": return { de: f.de, ate: f.ate };
  }
}

function consultaDaApi(f: Filtros): URLSearchParams {
  const q = new URLSearchParams();
  const { de, ate } = intervalo(f);
  if (de) q.set("de", de);
  if (ate) q.set("ate", ate);
  if (f.tipo) q.set("tipo", f.tipo);
  if (f.almoxarifado) q.set("almoxarifado", f.almoxarifado);
  if (f.situacao) q.set("situacao", f.situacao);
  for (const c of CAMPOS_TEXTO) if (f[c].trim()) q.set(c, f[c].trim());
  return q;
}

function textoDoPeriodo(f: Filtros): string {
  const { de, ate } = intervalo(f);
  if (f.periodo === "hoje") return "hoje";
  if (!de && !ate) return "em todo o período";
  if (de && ate) return de === ate ? `em ${diaParaTexto(de)}` : `de ${diaParaTexto(de).slice(0, 5)} a ${diaParaTexto(ate)}`;
  return de ? `desde ${diaParaTexto(de)}` : `até ${diaParaTexto(ate)}`;
}

export function Movimentacoes() {
  const [params, setParams] = useSearchParams();
  const f = lerFiltros(params);
  const consulta = consultaDaApi(f).toString();
  const datasInvalidas = f.periodo === "datas" && !!f.de && !!f.ate && f.de > f.ate;

  // "Carregar mais" aumenta o tamanho da página; trocar um filtro volta para a primeira.
  const [mais, setMais] = useState({ chave: consulta, paginas: 1 });
  const paginas = mais.chave === consulta ? mais.paginas : 1;
  const caminho = datasInvalidas ? null : `/movimentacoes?${consulta}${consulta ? "&" : ""}porPagina=${POR_PAGINA * paginas}`;
  const { dados, erro, carregando, recarregar } = useConsulta<PaginaHistorico>(caminho, 8000);
  const usuarios = useConsulta<{ id: string; nome: string }[]>("/movimentacoes/usuarios", 0).dados ?? [];
  const almoxarifados = useAlmoxarifados().lista ?? [];

  const [painelAberto, setPainelAberto] = useState(false);
  const [detalhe, setDetalhe] = useState<LinhaHistorico | null>(null);

  function alterar(mudancas: Partial<Record<keyof Filtros, string>>) {
    const p = new URLSearchParams(params);
    if (!p.has("periodo")) p.set("periodo", f.periodo); // o padrão depende do item: fixa o atual
    for (const [nome, valor] of Object.entries(mudancas)) {
      if (valor) p.set(nome, valor);
      else p.delete(nome);
    }
    setParams(p, { replace: true });
  }

  function escolherPeriodo(periodo: Periodo) {
    if (periodo === "datas") {
      // Começa com as datas do período atual, para só ajustar.
      const atual = intervalo(f);
      const hoje = diaEmSaoPaulo();
      alterar({ periodo, de: atual.de || somarDias(hoje, -6), ate: atual.ate || hoje });
    } else alterar({ periodo, de: "", ate: "" });
  }

  function limpar() {
    setParams(new URLSearchParams({ periodo: "7d" }), { replace: true });
  }

  const ativos = filtrosAtivos(f, usuarios, almoxarifados);
  // "Limpar filtros" só aparece quando algo difere do padrão (últimos 7 dias, sem outros filtros).
  const noPadrao = f.periodo === "7d" && ativos.length === 1;
  const exportar = `/api/exportar/movimentacoes.csv${consulta ? `?${consulta}` : ""}`;
  const linhas = dados?.movimentacoes ?? [];
  const atualizando = carregando && !!dados;

  return (
    <>
      <div className="hist-topo">
        <h1 className="tela-titulo">Movimentações</h1>
        {dados && !datasInvalidas && (
          <p className="hist-resumo" aria-live="polite">
            {dados.total} {dados.total === 1 ? "movimentação" : "movimentações"} {textoDoPeriodo(f)}
          </p>
        )}
        <div className="hist-acoes">
          <button type="button" className="btn-ler sec hist-botao-filtros" onClick={() => setPainelAberto(true)}>
            <SlidersHorizontal size={20} aria-hidden />
            Filtros{ativos.length > 0 && ` (${ativos.length})`}
          </button>
          <a className="btn-ler sec" href={exportar} download aria-label="Exportar CSV (abre no Excel)" title="Exportar CSV (abre no Excel)">
            <Download size={20} aria-hidden />
            <span className="hist-texto-exportar">Exportar CSV</span>
          </a>
        </div>
      </div>

      <section className="hist-filtros" aria-label="Filtros">
        <CamposFiltro f={f} usuarios={usuarios} almoxarifados={almoxarifados} alterar={alterar} escolherPeriodo={escolherPeriodo} />
        {!noPadrao && ativos.length > 0 && (
          <button type="button" className="link hist-limpar" onClick={limpar}>Limpar filtros</button>
        )}
      </section>

      {ativos.length > 0 && (
        <ul className="hist-ativos" aria-label="Filtros ativos">
          {ativos.map((a) => (
            <li key={a.chave}>
              <button type="button" className="chip" onClick={() => alterar(a.remover)} aria-label={`Remover filtro ${a.rotulo}`}>
                {a.rotulo} <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {erro && dados && <p className="aviso-atualizacao" role="status">Sem atualização: {erro}</p>}

      {datasInvalidas ? (
        <EstadoVazio icone={SearchX} titulo="Período inválido">A data final não pode ser anterior à inicial.</EstadoVazio>
      ) : carregando && !dados ? (
        <p className="hist-carregando" role="status">Carregando movimentações…</p>
      ) : erro && !dados ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar o histórico">
          {erro}{" "}
          <button type="button" className="link" onClick={() => void recarregar()}>Tentar de novo</button>
        </EstadoVazio>
      ) : linhas.length === 0 ? (
        ativos.length > 0 ? (
          <EstadoVazio icone={SearchX} titulo="Nenhuma movimentação com estes filtros">
            {noPadrao ? (
              <>Nada nos últimos 7 dias.{" "}
                <button type="button" className="link" onClick={() => escolherPeriodo("tudo")}>Ver todo o período</button></>
            ) : (
              <>Amplie o período ou{" "}
                <button type="button" className="link" onClick={limpar}>limpe os filtros</button>.</>
            )}
          </EstadoVazio>
        ) : (
          <EstadoVazio icone={ArrowLeftRight} titulo="Nenhuma movimentação registrada ainda">
            Entradas, saídas, transferências e inventários feitos na ficha do item aparecem aqui.
          </EstadoVazio>
        )
      ) : (
        <div className={atualizando ? "hist-resultado atualizando" : "hist-resultado"} aria-busy={atualizando}>
          <TabelaHistorico linhas={linhas} aoAbrir={setDetalhe} />
          <ListaHistorico linhas={linhas} aoAbrir={setDetalhe} />
          <div className="hist-mais">
            <span>Mostrando {linhas.length} de {dados!.total}</span>
            {linhas.length < dados!.total && (
              <button
                type="button"
                className="btn-ler sec"
                disabled={carregando}
                onClick={() => setMais({ chave: consulta, paginas: paginas + 1 })}
              >
                {carregando ? "Carregando…" : "Carregar mais"}
              </button>
            )}
          </div>
        </div>
      )}

      {detalhe && (
        <DetalheMovimentacao m={detalhe} aoFechar={() => setDetalhe(null)} aoEstornar={() => void recarregar()} />
      )}

      {painelAberto && (
        <PainelFiltros total={dados?.total} aoFechar={() => setPainelAberto(false)} aoLimpar={limpar} temFiltro={!noPadrao && ativos.length > 0}>
          <CamposFiltro f={f} usuarios={usuarios} almoxarifados={almoxarifados} alterar={alterar} escolherPeriodo={escolherPeriodo} />
        </PainelFiltros>
      )}
    </>
  );
}

/* ---------------- Filtros ---------------- */

interface PropsCampos {
  f: Filtros;
  usuarios: { id: string; nome: string }[];
  almoxarifados: Almoxarifado[];
  alterar: (m: Partial<Record<keyof Filtros, string>>) => void;
  escolherPeriodo: (p: Periodo) => void;
}

function CamposFiltro({ f, usuarios, almoxarifados, alterar, escolherPeriodo }: PropsCampos) {
  const id = useId();
  const hoje = diaEmSaoPaulo();
  return (
    <div className="hist-campos">
      <fieldset className="hist-grupo">
        <legend>Período</legend>
        <div className="chips">
          {PERIODOS.map((p) => (
            <button key={p.valor} type="button" className="chip" aria-pressed={f.periodo === p.valor} onClick={() => escolherPeriodo(p.valor)}>
              {p.rotulo}
            </button>
          ))}
        </div>
        {f.periodo === "datas" && (
          <div className="hist-datas">
            <label>
              De
              <input type="date" className="inp" value={f.de} max={f.ate || hoje} onChange={(e) => alterar({ de: e.target.value })} />
            </label>
            <label>
              Até
              <input type="date" className="inp" value={f.ate} min={f.de || undefined} max={hoje} onChange={(e) => alterar({ ate: e.target.value })} />
            </label>
          </div>
        )}
      </fieldset>

      <fieldset className="hist-grupo">
        <legend>Tipo</legend>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!f.tipo} onClick={() => alterar({ tipo: "" })}>Todos</button>
          {TIPOS.map((t) => {
            const Icone = TIPO[t].icone;
            return (
              <button key={t} type="button" className="chip" aria-pressed={f.tipo === t} onClick={() => alterar({ tipo: t })}>
                <Icone size={18} aria-hidden /> {TIPO[t].rotulo}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="hist-grupo">
        <legend>Aprovação</legend>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!f.situacao} onClick={() => alterar({ situacao: "" })}>Todas</button>
          {SITUACOES.map((x) => (
            <button key={x.valor} type="button" className="chip" aria-pressed={f.situacao === x.valor} onClick={() => alterar({ situacao: x.valor })}>
              {x.rotulo}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="hist-textos">
        <CampoTexto rotulo="Item" dica="Nome ou código ALM" valor={f.item} aoMudar={(v) => alterar({ item: v })} />
        <CampoTexto rotulo="Estação / cliente" dica="Código ou nome" valor={f.estacao} aoMudar={(v) => alterar({ estacao: v })} />
        <CampoTexto rotulo="Nº da OS ou NF" valor={f.os} aoMudar={(v) => alterar({ os: v })} />
        {almoxarifados.length > 1 && (
          <div className="campo-f">
            <label htmlFor={`${id}-almox`}>Almoxarifado</label>
            <select id={`${id}-almox`} className="inp" value={f.almoxarifado} onChange={(e) => alterar({ almoxarifado: e.target.value })}>
              <option value="">Todos</option>
              {almoxarifados.map((a) => <option key={a.id} value={a.id}>{a.nome}{a.ativo ? "" : " (desativado)"}</option>)}
            </select>
          </div>
        )}
        <div className="campo-f">
          <label htmlFor={`${id}-usuario`}>Usuário</label>
          <select id={`${id}-usuario`} className="inp" value={f.usuario} onChange={(e) => alterar({ usuario: e.target.value })}>
            <option value="">Todos</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}

/** Campo de texto que só atualiza o filtro quando a pessoa para de digitar. */
function CampoTexto({ rotulo, dica, valor, aoMudar }: { rotulo: string; dica?: string; valor: string; aoMudar: (v: string) => void }) {
  const id = useId();
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  useEffect(() => {
    if (texto.trim() === valor.trim()) return;
    const t = setTimeout(() => aoMudar(texto.trim()), 400);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="campo-f">
      <label htmlFor={id}>{rotulo}</label>
      <input id={id} type="search" className="inp" placeholder={dica} autoComplete="off" value={texto}
        onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && aoMudar(texto.trim())} />
    </div>
  );
}

function filtrosAtivos(f: Filtros, usuarios: { id: string; nome: string }[], almoxarifados: Almoxarifado[]) {
  const lista: { chave: string; rotulo: string; remover: Partial<Record<keyof Filtros, string>> }[] = [];
  if (f.periodo !== "tudo") {
    const { de, ate } = intervalo(f);
    const rotulo = f.periodo === "datas"
      ? [de && diaParaTexto(de).slice(0, 5), ate && diaParaTexto(ate).slice(0, 5)].filter(Boolean).join(" a ")
      : PERIODOS.find((p) => p.valor === f.periodo)!.rotulo;
    lista.push({ chave: "periodo", rotulo, remover: { periodo: "tudo", de: "", ate: "" } });
  }
  if (f.tipo) lista.push({ chave: "tipo", rotulo: TIPO[f.tipo].rotulo, remover: { tipo: "" } });
  if (f.situacao) lista.push({ chave: "situacao", rotulo: SITUACOES.find((x) => x.valor === f.situacao)!.rotulo, remover: { situacao: "" } });
  if (f.almoxarifado) {
    const nome = almoxarifados.find((a) => a.id === f.almoxarifado)?.nome ?? f.almoxarifado;
    lista.push({ chave: "almoxarifado", rotulo: nome, remover: { almoxarifado: "" } });
  }
  if (f.item) lista.push({ chave: "item", rotulo: f.item, remover: { item: "" } });
  if (f.estacao) lista.push({ chave: "estacao", rotulo: f.estacao, remover: { estacao: "" } });
  if (f.os) lista.push({ chave: "os", rotulo: f.os, remover: { os: "" } });
  if (f.usuario) {
    const nome = usuarios.find((u) => u.id === f.usuario)?.nome ?? "Usuário";
    lista.push({ chave: "usuario", rotulo: nome, remover: { usuario: "" } });
  }
  return lista;
}

/** Painel que sobe de baixo, no celular. Os filtros valem na hora; o botão só fecha. */
function PainelFiltros({ total, temFiltro, aoFechar, aoLimpar, children }: {
  total?: number; temFiltro: boolean; aoFechar: () => void; aoLimpar: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="painel-filtros" aria-labelledby="painel-filtros-titulo" onClose={aoFechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="painel-filtros-topo">
        <h2 id="painel-filtros-titulo">Filtros</h2>
        <button type="button" className="painel-fechar" aria-label="Fechar filtros" onClick={() => ref.current?.close()}>
          <X size={22} aria-hidden />
        </button>
      </div>
      <div className="painel-filtros-corpo">{children}</div>
      <div className="painel-filtros-rodape">
        <button type="button" className="btn-ler sec" onClick={aoLimpar} disabled={!temFiltro}>Limpar</button>
        <button type="button" className="btn-ler prim" onClick={() => ref.current?.close()}>
          {total === undefined ? "Ver resultados" : `Ver ${total} ${total === 1 ? "movimentação" : "movimentações"}`}
        </button>
      </div>
    </dialog>
  );
}

/* ---------------- Resultados ---------------- */

/** Quantidade como o almoxarife lê: −2 saiu, +5 entrou, =7 contado (com a diferença). */
function Quantidade({ m }: { m: LinhaHistorico }) {
  if (!valeu(m)) {
    // Pedido aguardando ou rejeitado: mostra o que foi pedido, sem efeito no saldo.
    return <span className="hist-qtd suave">{m.tipo === "INVENTARIO" ? `=${m.quantidade}` : m.quantidade}</span>;
  }
  if (ehTransferencia(m)) return <span className="hist-qtd">{m.quantidade} un.</span>;
  if (m.tipo === "INVENTARIO") {
    const d = m.saldoPosterior - m.saldoAnterior;
    return (
      <>
        <span className="hist-qtd">={m.quantidade}</span>
        <small className="hist-dif">{d === 0 ? "sem diferença" : `dif. ${d > 0 ? "+" : "−"}${Math.abs(d)}`}</small>
      </>
    );
  }
  const v = variacao(m);
  return <span className={`hist-qtd ${v.classe}`}>{v.texto}</span>;
}

function Saldo({ m }: { m: LinhaHistorico }) {
  if (!valeu(m)) return <span className="hist-saldo suave">—</span>;
  return (
    <span className="hist-saldo" aria-label={`Saldo de ${m.saldoAnterior} para ${m.saldoPosterior}`}>
      {m.saldoAnterior} → <b>{m.saldoPosterior}</b>
    </span>
  );
}

function Observacao({ m }: { m: LinhaHistorico }) {
  return m.observacao ? <span className="hist-obs">{m.observacao}</span> : null;
}

/** No celular, só mostra o almoxarifado quando não é o central (o caso comum). */
const almoxDiferenteDoCentral = (m: LinhaHistorico) => m.almoxarifado.id !== "central";

/** Clique na linha abre o detalhe, menos quando foi num link ou botão dentro dela. */
const cliqueNaLinha = (abrir: () => void) => (e: React.MouseEvent) => {
  if (!(e.target as HTMLElement).closest("a, button")) abrir();
};

function TabelaHistorico({ linhas, aoAbrir }: { linhas: LinhaHistorico[]; aoAbrir: (m: LinhaHistorico) => void }) {
  return (
    <div className="tabela-moldura hist-tabela">
      <table className="tabela">
        <thead>
          <tr>
            <th scope="col">Data e hora</th>
            <th scope="col" className="col-desk">Tipo</th>
            <th scope="col">Item</th>
            <th scope="col" className="num">Qtd.</th>
            <th scope="col" className="num">Saldo</th>
            <th scope="col" className="col-desk">Almoxarifado</th>
            <th scope="col" className="col-desk">Estação / origem</th>
            <th scope="col" className="col-desk">OS / NF</th>
            <th scope="col">Motivo<span className="so-tablet"> e destino</span></th>
            <th scope="col" className="col-desk">Usuário</th>
            <th scope="col" className="hist-col-ver"><span className="sr-only">Detalhes</span></th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((m) => {
            const destino = [m.estacao, m.os].filter(Boolean).join(" · ");
            return (
              <tr key={m.id} className={`hist-linha${m.estornada || m.situacao === "rejeitada" ? " estornada" : ""}`} onClick={cliqueNaLinha(() => aoAbrir(m))}>
                <td className="hist-quando">
                  {formatarSoData(m.dataHora)}
                  <small>{formatarHora(m.dataHora)}<span className="so-tablet"> · {m.usuario.nome}</span></small>
                </td>
                <td className="col-desk"><Tipo m={m} /><MarcaPedido m={m} /></td>
                <td>
                  <Link to={`/itens/${m.item.codigo}`} className="hist-item">
                    <FotoItem src={m.item.foto} className="mini" />
                    <span>
                      <b>{m.item.nome}</b>
                      <span className="cod">{m.item.codigo}</span>
                      {m.estornada && <span className="marca-estornada">estornada</span>}
                      <span className="so-tablet"><MarcaPedido m={m} /></span>
                    </span>
                  </Link>
                </td>
                <td className="num"><Quantidade m={m} /></td>
                <td className="num"><Saldo m={m} /></td>
                <td className="col-desk hist-almox">{rotaAlmox(m)}</td>
                <td className="col-desk">{m.estacao ?? <span className="suave">—</span>}</td>
                <td className="col-desk hist-os">{m.os ?? <span className="suave">—</span>}</td>
                <td>
                  {m.motivo}
                  <Observacao m={m} />
                  <span className="so-tablet hist-destino"><Tipo m={m} />{destino && ` · ${destino}`}</span>
                </td>
                <td className="col-desk">{m.usuario.nome}</td>
                <td className="hist-col-ver">
                  <button type="button" className="hist-ver" aria-label={`Detalhes: ${TIPO[m.tipo].rotulo} de ${m.item.nome}, ${formatarSoData(m.dataHora)} ${formatarHora(m.dataHora)}`}
                    onClick={() => aoAbrir(m)}>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Celular: cartões agrupados por dia; o cartão abre o detalhe da movimentação. */
function ListaHistorico({ linhas, aoAbrir }: { linhas: LinhaHistorico[]; aoAbrir: (m: LinhaHistorico) => void }) {
  const hoje = diaEmSaoPaulo();
  const grupos: { dia: string; rotulo: string; itens: LinhaHistorico[] }[] = [];
  for (const m of linhas) {
    const dia = diaEmSaoPaulo(m.dataHora);
    if (grupos.at(-1)?.dia !== dia) grupos.push({ dia, rotulo: rotuloDoDia(m.dataHora, hoje), itens: [] });
    grupos.at(-1)!.itens.push(m);
  }
  return (
    <div className="hist-lista-dias">
      {grupos.map((g) => (
        <section key={g.dia} aria-label={g.rotulo}>
          <h2 className="hist-dia">{g.rotulo}</h2>
          <ul>
            {g.itens.map((m) => (
              <li key={m.id} className={m.estornada || m.situacao === "rejeitada" ? "estornada" : undefined}>
                <button type="button" className="hist-cartao" onClick={() => aoAbrir(m)}>
                  <FotoItem src={m.item.foto} className="hist-cartao-foto" />
                  <span className="hist-cartao-nome">
                    <b>{m.item.nome}</b>
                    <span className="cod">{m.item.codigo}</span>
                    {m.estornada && <span className="marca-estornada">estornada</span>}
                    <MarcaPedido m={m} />
                  </span>
                  <span className="hist-cartao-qtd"><Quantidade m={m} /></span>
                  <span className="hist-cartao-meta">
                    {[TIPO[m.tipo].rotulo, ehTransferencia(m) || almoxDiferenteDoCentral(m) ? rotaAlmox(m) : null, m.estacao, m.os, formatarHora(m.dataHora), m.usuario.nome].filter(Boolean).join(" · ")}
                    {m.tipo !== "INVENTARIO" && m.motivo && <span className="hist-cartao-motivo">{m.motivo}</span>}
                    <Observacao m={m} />
                  </span>
                  <span className="hist-cartao-saldo"><Saldo m={m} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
