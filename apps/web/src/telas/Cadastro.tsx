import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate, useParams } from "react-router";
import {
  ArchiveRestore, ArchiveX, Check, ChevronLeft, ClipboardCheck, Lock, Minus, PackageSearch, Plus, Printer,
  RefreshCw, Search, ShieldCheck, SquarePlus, TriangleAlert,
} from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { useOcultarBarraInferior } from "../barraInferior";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import { Modal } from "../componentes/Modal";
import { enviarFila, FotosDoItem, FotosNaFila, type FotoNaFila } from "../componentes/FotosItem";
import type { FichaItem, FotoCadastro, ItemCadastro } from "../tipos";

/*
 * Cadastro de itens (Administrador — etapa 7), pensado primeiro para o tablet:
 * - tablet deitado e computador: lista à esquerda, formulário à direita;
 * - tablet em pé e celular: a lista abre o formulário em tela cheia.
 * Rotas: /cadastro (lista), /cadastro/novo, /cadastro/ALM000023.
 */

export function Cadastro() {
  const { pode } = useSessao();
  if (!pode("ADMIN")) {
    return (
      <>
        <h1 className="tela-titulo">Cadastro</h1>
        <EstadoVazio icone={Lock} titulo="Só para Administrador">
          Peça ao responsável pelo almoxarifado para cadastrar ou editar itens.
        </EstadoVazio>
      </>
    );
  }
  return <CadastroAdmin />;
}

function CadastroAdmin() {
  const { codigo: parametro } = useParams();
  const novo = parametro === "novo";
  const codigo = novo ? undefined : parametro;
  const local = useLocation();
  const lista = useConsulta<ItemCadastro[]>("/cadastro/itens", 0);
  const comFormulario = novo || !!codigo;
  useOcultarBarraInferior(comFormulario); // no celular, o rodapé de salvar toma o lugar da barra

  // Ao abrir outro item no tablet em pé/celular, começa do topo.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [codigo, novo]);

  return (
    <div className={`cad ${comFormulario ? "cad-com-form" : "cad-so-lista"}`}>
      <ListaCadastro estado={lista} selecionado={codigo?.toUpperCase()} />
      <div className="cad-painel">
        {novo ? (
          <NovoItem key={local.key} aoSalvar={() => void lista.recarregar()} />
        ) : codigo ? (
          <EditarItem key={codigo} codigo={codigo.toUpperCase()} aoSalvar={() => void lista.recarregar()} />
        ) : (
          <div className="cad-vazio">
            <EstadoVazio icone={SquarePlus} titulo="Escolha um item na lista">
              Ou <Link to="/cadastro/novo">cadastre um item novo</Link>.
            </EstadoVazio>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------- Lista ---------------- */

const normalizar = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

function ListaCadastro({ estado, selecionado }: { estado: ReturnType<typeof useConsulta<ItemCadastro[]>>; selecionado?: string }) {
  const [busca, setBusca] = useState("");
  const [foraDeUso, setForaDeUso] = useState(false);
  const itens = estado.dados ?? [];
  const emUso = itens.filter((i) => i.ativo);
  const inativos = itens.filter((i) => !i.ativo);

  // Ao abrir um item fora de uso direto pelo endereço, a lista mostra o grupo dele.
  useEffect(() => {
    const sel = itens.find((i) => i.codigo === selecionado);
    if (sel) setForaDeUso(!sel.ativo);
  }, [selecionado, estado.dados]); // eslint-disable-line react-hooks/exhaustive-deps

  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  const visiveis = (foraDeUso ? inativos : emUso).filter((i) => {
    const alvo = normalizar(`${i.nome} ${i.codigo} ${i.etiquetaMnt ?? ""}`);
    return termos.every((t) => alvo.includes(t));
  });

  return (
    <aside className="cad-lista" aria-label="Itens cadastrados">
      <div className="cad-lista-topo">
        <div className="cad-lista-titulo">
          <h1 className="tela-titulo">Cadastro</h1>
          <div className="cad-lista-botoes">
            <Link to="/cadastro/etiquetas" className="btn-ler sec" aria-label="Imprimir etiquetas" title="Imprimir etiquetas">
              <Printer size={20} aria-hidden /><span className="cad-texto-etiquetas">Etiquetas</span>
            </Link>
            <Link to="/cadastro/novo" className="btn-ler prim"><Plus size={20} aria-hidden /> Novo item</Link>
          </div>
        </div>
        <label className="campo-busca">
          <Search size={20} aria-hidden />
          <input type="search" placeholder="Buscar nome, código ou etiqueta" aria-label="Buscar item no cadastro"
            autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </label>
        <div className="chips" role="group" aria-label="Mostrar">
          <button type="button" className="chip" aria-pressed={!foraDeUso} onClick={() => setForaDeUso(false)}>
            Em uso{estado.dados ? ` (${emUso.length})` : ""}
          </button>
          <button type="button" className="chip" aria-pressed={foraDeUso} onClick={() => setForaDeUso(true)}>
            Fora de uso{estado.dados ? ` (${inativos.length})` : ""}
          </button>
        </div>
      </div>

      {estado.carregando && !estado.dados ? (
        <p className="cad-lista-msg" role="status">Carregando itens…</p>
      ) : estado.erro && !estado.dados ? (
        <p className="cad-lista-msg">
          {estado.erro}{" "}
          <button type="button" className="link" onClick={() => void estado.recarregar()}>Tentar de novo</button>
        </p>
      ) : visiveis.length === 0 ? (
        <p className="cad-lista-msg">
          {busca ? "Nenhum item com essa busca." : foraDeUso ? "Nenhum item fora de uso." : "Nenhum item cadastrado ainda."}
        </p>
      ) : (
        <ul>
          {visiveis.map((i) => (
            <li key={i.codigo}>
              <NavLink to={`/cadastro/${i.codigo}`} className={i.codigo === selecionado ? "sel" : undefined}
                aria-current={i.codigo === selecionado ? "page" : undefined}>
                <FotoItem src={i.foto} className="cad-mini" />
                <span className="cad-lista-nome">
                  <b>{i.nome}</b>
                  <span className="cod">{i.codigo}</span>
                </span>
                {i.categoria === "MNT" && <span className="mini-tag mnt">MNT</span>}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

/* ---------------- Formulário ---------------- */

interface Campos {
  nome: string;
  descricao: string;
  categoria: "EST" | "MNT";
  etiquetaMnt: string;
  estoqueMinimo: number;
  pontoReposicao: number;
  estoqueMaximo: number;
  exigeAprovacao: boolean;
  local: string;
}
type Erros = Partial<Record<keyof Campos | "geral", string>>;

const VAZIO: Campos = { nome: "", descricao: "", categoria: "EST", etiquetaMnt: "", estoqueMinimo: 0, pontoReposicao: 0, estoqueMaximo: 0, exigeAprovacao: false, local: "" };

const camposDaFicha = (it: FichaItem["item"]): Campos => ({
  nome: it.nome,
  descricao: it.descricao ?? "",
  categoria: it.categoria,
  etiquetaMnt: it.etiquetaMnt ?? "",
  estoqueMinimo: it.estoqueMinimo,
  pontoReposicao: it.pontoReposicao,
  estoqueMaximo: it.estoqueMaximo,
  exigeAprovacao: it.exigeAprovacao,
  local: it.local ?? "",
});

function corpoParaApi(c: Campos) {
  return {
    nome: c.nome,
    descricao: c.descricao,
    categoria: c.categoria,
    etiquetaMnt: c.categoria === "MNT" ? c.etiquetaMnt : null,
    estoqueMinimo: c.categoria === "EST" ? c.estoqueMinimo : 0,
    pontoReposicao: c.categoria === "EST" ? c.pontoReposicao : 0,
    estoqueMaximo: c.categoria === "EST" ? c.estoqueMaximo : 0,
    exigeAprovacao: c.categoria === "EST" ? c.exigeAprovacao : false,
    local: c.categoria === "EST" ? c.local : null,
  };
}

function validar(c: Campos): Erros {
  const e: Erros = {};
  if (c.nome.trim().length < 2) e.nome = "Informe o nome do item (pelo menos 2 caracteres).";
  if (c.categoria !== "EST") return e;
  const rotulos = { estoqueMinimo: "Estoque mínimo", pontoReposicao: "Ponto de reposição", estoqueMaximo: "Estoque máximo" } as const;
  for (const [campo, rotulo] of Object.entries(rotulos) as [keyof typeof rotulos, string][]) {
    if (!Number.isInteger(c[campo]) || c[campo] < 0) e[campo] = `${rotulo} deve ser um número inteiro, 0 ou mais.`;
  }
  if (Object.keys(e).length) return e;
  // RN17: mínimo ≤ reposição ≤ máximo, comparando só os definidos (0 = não definido).
  const { estoqueMinimo: min, pontoReposicao: rep, estoqueMaximo: max } = c;
  if (min > 0 && rep > 0 && rep < min) e.pontoReposicao = `O ponto de reposição (${rep}) não pode ser menor que o mínimo (${min}).`;
  else if (rep > 0 && max > 0 && max < rep) e.estoqueMaximo = `O máximo (${max}) não pode ser menor que o ponto de reposição (${rep}).`;
  else if (min > 0 && max > 0 && max < min) e.estoqueMaximo = `O máximo (${max}) não pode ser menor que o mínimo (${min}).`;
  return e;
}

function errosDaApi(err: unknown): Erros {
  if (err instanceof ErroApi) {
    const campos = (err.dados as { campos?: Erros } | undefined)?.campos;
    return campos && Object.keys(campos).length ? campos : { geral: err.message };
  }
  return { geral: "Erro inesperado. Tente de novo." };
}

/** Avisa se a página for fechada com alterações não salvas. */
function useAvisoAoSair(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [ativo]);
}

function NovoItem({ aoSalvar }: { aoSalvar: () => void }) {
  const avisar = useAvisar();
  const [campos, setCampos] = useState<Campos>(VAZIO);
  const [fila, setFila] = useState<FotoNaFila[]>([]);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState<null | "item" | { enviadas: number }>(null);
  const [criado, setCriado] = useState<{ ficha: FichaItem; enviadas: number; falhas: { nome: string; erro: string }[] } | null>(null);
  const proximo = useConsulta<{ codigo: string }>("/cadastro/proximo-codigo", 0).dados?.codigo;
  const alterado = !criado && (campos.nome.trim() !== "" || fila.length > 0);
  useAvisoAoSair(alterado);

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (salvando) return;
    const e = validar(campos);
    setErros(e);
    if (Object.keys(e).length) return focarErro();
    setSalvando("item");
    try {
      const ficha = await api<FichaItem>("/itens", { method: "POST", body: JSON.stringify(corpoParaApi(campos)) });
      setSalvando({ enviadas: 0 });
      const r = await enviarFila(ficha.item.codigo, fila, (n) => setSalvando({ enviadas: n }));
      // Busca de novo para ter as fotos já processadas pelo servidor.
      const atual = await api<FichaItem>(`/itens/${ficha.item.codigo}`).catch(() => ficha);
      aoSalvar();
      avisarEstoqueMudou();
      setCriado({ ficha: atual, ...r });
      avisar({ tipo: "sucesso", titulo: `Item cadastrado: ${ficha.item.codigo}`, texto: ficha.item.nome });
    } catch (err) {
      setErros(errosDaApi(err));
      focarErro();
    } finally {
      setSalvando(null);
    }
  }

  if (criado) return <Concluido {...criado} />;

  const textoSalvando = salvando === "item" ? "Cadastrando…"
    : salvando ? `Enviando fotos (${salvando.enviadas} de ${fila.length})…` : null;

  return (
    <form className="cad-form" onSubmit={salvar} noValidate>
      <TopoFormulario titulo="Novo item" codigo={proximo} proximo />
      <BlocoIdentificacao campos={campos} setCampos={setCampos} erros={erros} setErros={setErros} />
      <BlocoCategoria campos={campos} setCampos={setCampos} />
      <BlocoEstoque campos={campos} setCampos={setCampos} erros={erros} setErros={setErros} />
      <section className="cad-bloco" aria-labelledby="fotos-titulo">
        <h2 id="fotos-titulo">Fotos <small>a primeira aparece na lista e nas confirmações</small></h2>
        <FotosNaFila fila={fila} aoMudar={setFila} />
      </section>
      <Rodape erroGeral={erros.geral} msg={textoSalvando ?? (alterado ? "Ainda não cadastrado" : undefined)}>
        <Link to="/cadastro" className="btn-ler sec">Cancelar</Link>
        <button type="submit" className="btn-ler prim" disabled={!!salvando}>{textoSalvando ? "Aguarde…" : "Cadastrar item"}</button>
      </Rodape>
    </form>
  );
}

function EditarItem({ codigo, aoSalvar }: { codigo: string; aoSalvar: () => void }) {
  const consulta = useConsulta<FichaItem>(`/itens/${encodeURIComponent(codigo)}`, 0);
  if (!consulta.dados) {
    return consulta.status === 404 ? (
      <EstadoVazio icone={PackageSearch} titulo={`Item ${codigo} não encontrado`}>
        <Link to="/cadastro">Voltar para a lista</Link>
      </EstadoVazio>
    ) : consulta.erro ? (
      <EstadoVazio icone={RefreshCw} titulo="Não foi possível abrir o item">
        {consulta.erro}{" "}
        <button type="button" className="link" onClick={() => void consulta.recarregar()}>Tentar de novo</button>
      </EstadoVazio>
    ) : (
      <div className="ficha-carregando" aria-busy="true" aria-label="Carregando item" />
    );
  }
  return <Editor ficha={consulta.dados} aoSalvar={aoSalvar} />;
}

function Editor({ ficha, aoSalvar }: { ficha: FichaItem; aoSalvar: () => void }) {
  const avisar = useAvisar();
  const [original, setOriginal] = useState<Campos>(() => camposDaFicha(ficha.item));
  const [campos, setCampos] = useState<Campos>(original);
  const [fotos, setFotos] = useState<FotoCadastro[]>(ficha.item.fotos);
  const [ativo, setAtivo] = useState(ficha.item.ativo);
  const [erros, setErros] = useState<Erros>({});
  const [salvando, setSalvando] = useState(false);
  const [confirmarForaDeUso, setConfirmarForaDeUso] = useState(false);
  const codigo = ficha.item.codigo;
  const temMovimentacoes = ficha.movimentacoes.length > 0;
  const alterado = JSON.stringify(corpoParaApi(campos)) !== JSON.stringify(corpoParaApi(original));
  useAvisoAoSair(alterado);

  // Lista e ficha mostram a foto principal nova.
  useEffect(() => {
    if (fotos !== ficha.item.fotos) { aoSalvar(); avisarEstoqueMudou(); }
  }, [fotos]); // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    if (salvando || !alterado) return;
    const e = validar(campos);
    setErros(e);
    if (Object.keys(e).length) return focarErro();
    setSalvando(true);
    try {
      const r = await api<FichaItem>(`/itens/${codigo}`, { method: "PATCH", body: JSON.stringify(corpoParaApi(campos)) });
      const salvos = camposDaFicha(r.item);
      setOriginal(salvos);
      setCampos(salvos);
      aoSalvar();
      avisarEstoqueMudou();
      avisar({ tipo: "sucesso", titulo: "Cadastro salvo", texto: `${r.item.nome} · ${codigo}` });
    } catch (err) {
      setErros(errosDaApi(err));
      focarErro();
    } finally {
      setSalvando(false);
    }
  }

  async function mudarSituacao(novo: boolean) {
    try {
      await api(`/itens/${codigo}`, { method: "PATCH", body: JSON.stringify({ ativo: novo }) });
      setAtivo(novo);
      aoSalvar();
      avisarEstoqueMudou();
      avisar({ tipo: "sucesso", titulo: novo ? "Item voltou a ser usado" : "Item marcado como fora de uso", texto: `${campos.nome} · ${codigo}` });
    } catch (err) {
      avisar({ tipo: "erro", titulo: "Não foi possível mudar a situação", texto: err instanceof Error ? err.message : undefined });
    } finally {
      setConfirmarForaDeUso(false);
    }
  }

  return (
    <form className="cad-form" onSubmit={salvar} noValidate>
      <TopoFormulario titulo="Editar item" codigo={codigo} />
      {!ativo && (
        <div className="faixa-info"><ArchiveX size={20} aria-hidden /> Item fora de uso: não aparece no estoque e não aceita movimentações.</div>
      )}
      <BlocoIdentificacao campos={campos} setCampos={setCampos} erros={erros} setErros={setErros} exceto={codigo} original={original.nome} />
      <BlocoCategoria campos={campos} setCampos={setCampos} travada={temMovimentacoes} erro={erros.categoria} />
      <BlocoEstoque campos={campos} setCampos={setCampos} erros={erros} setErros={setErros} />
      <section className="cad-bloco" aria-labelledby="fotos-titulo">
        <h2 id="fotos-titulo">Fotos <small>a primeira aparece na lista e nas confirmações · salvas na hora</small></h2>
        <FotosDoItem codigo={codigo} fotos={fotos} aoMudar={setFotos} />
      </section>

      <section className="cad-bloco cad-situacao" aria-labelledby="situacao-titulo">
        <div>
          <h2 id="situacao-titulo">{ativo ? "Em uso" : "Fora de uso"}</h2>
          <p>{ativo
            ? "Fora de uso, o item some do estoque, mas o histórico continua. O código nunca é reutilizado."
            : "O item não aparece no estoque. Ao voltar a usar, o saldo continua de onde parou."}</p>
        </div>
        {ativo ? (
          <button type="button" className="btn-ler sec perigo" onClick={() => setConfirmarForaDeUso(true)}>
            <ArchiveX size={20} aria-hidden /> Marcar como fora de uso
          </button>
        ) : (
          <button type="button" className="btn-ler sec" onClick={() => void mudarSituacao(true)}>
            <ArchiveRestore size={20} aria-hidden /> Voltar a usar
          </button>
        )}
      </section>

      <p className="cad-link-ficha">
        <Link to={`/itens/${codigo}`}>Abrir a ficha deste item</Link>
        {ativo && <Link to={`/cadastro/etiquetas?itens=${codigo}`}><Printer size={18} aria-hidden /> Imprimir etiqueta</Link>}
      </p>

      <Rodape erroGeral={erros.geral} msg={salvando ? "Salvando…" : alterado ? "Alterações não salvas" : undefined}>
        <button type="button" className="btn-ler sec" disabled={!alterado || salvando}
          onClick={() => { setCampos(original); setErros({}); }}>Desfazer</button>
        <button type="submit" className="btn-ler prim" disabled={!alterado || salvando}>{salvando ? "Salvando…" : "Salvar alterações"}</button>
      </Rodape>

      {confirmarForaDeUso && (
        <Modal titulo="Marcar como fora de uso?" aoFechar={() => setConfirmarForaDeUso(false)}>
          <div className="modal-form">
            <div className="cad-confirma-item">
              <FotoItem src={fotos[0]?.url ?? null} className="cad-mini" />
              <span><b>{campos.nome}</b><span className="cod">{codigo}</span></span>
            </div>
            {campos.categoria === "EST" && (ficha.item.saldo ?? 0) > 0 && (
              <p className="cad-alerta"><TriangleAlert size={20} aria-hidden /> Ainda há <b>{ficha.item.saldo}</b> em estoque no sistema.</p>
            )}
            <p className="modal-texto">O item deixa de aparecer no estoque e não aceita novas movimentações. O histórico continua e dá para voltar a usar depois.</p>
            <div className="modal-botoes">
              <button type="button" className="btn-ler sec" onClick={() => setConfirmarForaDeUso(false)}>Cancelar</button>
              <button type="button" className="btn-ler prim" onClick={() => void mudarSituacao(false)}>Marcar como fora de uso</button>
            </div>
          </div>
        </Modal>
      )}
    </form>
  );
}

/* ---------------- Peças do formulário ---------------- */

function focarErro() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>(".cad-form [aria-invalid='true'], .cad-form .cad-erro-geral")?.focus());
}

function TopoFormulario({ titulo, codigo, proximo }: { titulo: string; codigo?: string; proximo?: boolean }) {
  return (
    <div className="cad-form-topo">
      <Link to="/cadastro" className="voltar cad-voltar"><ChevronLeft size={20} aria-hidden /> Itens</Link>
      <h2 className="cad-form-titulo">{titulo}</h2>
      {codigo && (
        <span className="cad-codigo">{codigo}{proximo && <small>próximo código</small>}</span>
      )}
    </div>
  );
}

interface PropsBloco {
  campos: Campos;
  setCampos: (f: (c: Campos) => Campos) => void;
  erros?: Erros;
  setErros?: (f: (e: Erros) => Erros) => void;
}

function useCampo({ campos, setCampos, erros = {}, setErros }: PropsBloco) {
  const id = useId();
  return (nome: keyof Campos) => ({
    id: `${id}-${nome}`,
    "aria-invalid": erros[nome] ? (true as const) : undefined,
    "aria-describedby": erros[nome] ? `${id}-${nome}-erro` : undefined,
    erro: erros[nome] ? <span id={`${id}-${nome}-erro`} className="erro-campo">{erros[nome]}</span> : null,
    mudar: <K extends keyof Campos>(valor: Campos[K]) => {
      setCampos((c) => ({ ...c, [nome]: valor }));
      setErros?.((e) => (e[nome] ? { ...e, [nome]: undefined } : e));
    },
    valor: campos[nome],
  });
}

function BlocoIdentificacao(props: PropsBloco & { exceto?: string; original?: string }) {
  const campo = useCampo(props);
  const nome = campo("nome");
  const descricao = campo("descricao");
  return (
    <section className="cad-bloco" aria-labelledby="ident-titulo">
      <h2 id="ident-titulo">Identificação</h2>
      <div className="campo-f">
        <label htmlFor={nome.id}>Nome do item</label>
        <input id={nome.id} className="inp" autoComplete="off" maxLength={120} value={nome.valor as string}
          aria-invalid={nome["aria-invalid"]} aria-describedby={nome["aria-describedby"]}
          onChange={(e) => nome.mudar(e.target.value)} />
        {nome.erro}
      </div>
      <Parecidos nome={props.campos.nome} exceto={props.exceto} original={props.original} />
      <div className="campo-f">
        <label htmlFor={descricao.id}>Descrição <small>modelo, fabricante, aplicação, faixa</small></label>
        <textarea id={descricao.id} className="inp" rows={3} maxLength={1000} value={descricao.valor as string}
          placeholder="Ex.: modelo, fabricante, faixa de medição e onde é usado"
          aria-invalid={descricao["aria-invalid"]} aria-describedby={descricao["aria-describedby"]}
          onChange={(e) => descricao.mudar(e.target.value)} />
        {descricao.erro}
      </div>
    </section>
  );
}

/** RN09: enquanto o nome é digitado, mostra itens com nome parecido (foto + código). */
function Parecidos({ nome, exceto, original }: { nome: string; exceto?: string; original?: string }) {
  const [lista, setLista] = useState<ItemCadastro[]>([]);
  const consulta = nome.trim();
  const mudou = consulta !== (original ?? "").trim();
  useEffect(() => {
    if (consulta.length < 3 || !mudou) return setLista([]);
    let atual = true;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ nome: consulta, ...(exceto && { exceto }) });
      api<ItemCadastro[]>(`/cadastro/parecidos?${q}`).then((r) => atual && setLista(r)).catch(() => undefined);
    }, 400);
    return () => { atual = false; clearTimeout(t); };
  }, [consulta, exceto, mudou]);

  if (lista.length === 0) return null;
  return (
    <div className="cad-parecidos" role="status">
      <b><TriangleAlert size={20} aria-hidden /> Já existem itens com nome parecido</b>
      <span>Nomes parecidos são itens diferentes. Confira se a peça já está cadastrada:</span>
      <ul>
        {lista.map((i) => (
          <li key={i.codigo}>
            <FotoItem src={i.foto} className="cad-mini" />
            <span className="cad-parecidos-nome">{i.nome}{!i.ativo && <small> (fora de uso)</small>}</span>
            <Link to={`/cadastro/${i.codigo}`} className="cod" target="_blank" rel="noopener" title="Abrir em outra aba">{i.codigo}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BlocoCategoria({ campos, setCampos, travada, erro }: PropsBloco & { travada?: boolean; erro?: string }) {
  const opcoes = [
    { valor: "EST" as const, rotulo: "Estoque (EST)" },
    { valor: "MNT" as const, rotulo: "MNT · controlado no Oracle" },
  ];
  return (
    <section className="cad-bloco" aria-labelledby="cat-titulo">
      <h2 id="cat-titulo">Categoria</h2>
      <div className="cad-seg" role="radiogroup" aria-labelledby="cat-titulo">
        {opcoes.map((o) => (
          <button key={o.valor} type="button" role="radio" aria-checked={campos.categoria === o.valor}
            disabled={travada && campos.categoria !== o.valor}
            onClick={() => setCampos((c) => ({ ...c, categoria: o.valor }))}>
            {o.rotulo}
          </button>
        ))}
      </div>
      {erro ? <span className="erro-campo">{erro}</span> : (
        <p className="cad-dica">
          {travada
            ? "A categoria não muda depois que o item tem movimentações."
            : campos.categoria === "MNT"
              ? "Item MNT não tem saldo nem movimentação aqui: aparece só na aba MNT · Oracle, para identificação."
              : "Item de estoque: tem saldo, mínimo e movimentações."}
        </p>
      )}
    </section>
  );
}

function BlocoEstoque(props: PropsBloco) {
  const campo = useCampo(props);
  const local = campo("local");
  const etiqueta = campo("etiquetaMnt");
  const aprovacaoId = useId();

  if (props.campos.categoria === "MNT") {
    return (
      <section className="cad-bloco" aria-labelledby="mnt-titulo">
        <h2 id="mnt-titulo">Oracle</h2>
        <div className="campo-f cad-campo-curto">
          <label htmlFor={etiqueta.id}>Etiqueta MNT <small>nº de patrimônio no Oracle</small></label>
          <input id={etiqueta.id} className="inp" autoComplete="off" maxLength={40} value={etiqueta.valor as string}
            aria-invalid={etiqueta["aria-invalid"]} aria-describedby={etiqueta["aria-describedby"]}
            onChange={(e) => etiqueta.mudar(e.target.value)} />
          {etiqueta.erro}
        </div>
      </section>
    );
  }

  return (
    <section className="cad-bloco" aria-labelledby="est-titulo">
      <h2 id="est-titulo">Estoque <small>0 = não definido</small></h2>
      <div className="cad-niveis">
        <CampoNivel {...props} nome="estoqueMinimo" rotulo="Estoque mínimo" dica="crítico quando o saldo chegar aqui" />
        <CampoNivel {...props} nome="pontoReposicao" rotulo="Ponto de reposição" dica="hora de pedir mais" />
        <CampoNivel {...props} nome="estoqueMaximo" rotulo="Estoque máximo" dica="a compra sugerida completa até aqui" />
      </div>
      <div className="campo-f cad-campo-curto">
        <label htmlFor={local.id}>Local <small>prateleira ou posição</small></label>
        <input id={local.id} className="inp" autoComplete="off" maxLength={80} value={local.valor as string}
          placeholder="Ex.: Prateleira A, nível 2"
          aria-invalid={local["aria-invalid"]} aria-describedby={local["aria-describedby"]}
          onChange={(e) => local.mudar(e.target.value)} />
        {local.erro}
      </div>
      <label className="cad-caixa" htmlFor={aprovacaoId}>
        <input id={aprovacaoId} type="checkbox" checked={props.campos.exigeAprovacao}
          onChange={(e) => { const v = e.target.checked; props.setCampos((c) => ({ ...c, exigeAprovacao: v })); }} />
        <span>
          <b><ShieldCheck size={18} aria-hidden /> Saída e transferência exigem aprovação</b>
          <small>O pedido do Operador fica reservado até um Administrador aprovar. Inventário de Operador sempre passa por aprovação.</small>
        </span>
      </label>
    </section>
  );
}

type CampoNumerico = "estoqueMinimo" | "pontoReposicao" | "estoqueMaximo";

function CampoNivel(props: PropsBloco & { nome: CampoNumerico; rotulo: string; dica: string }) {
  const c = useCampo(props)(props.nome);
  const valor = props.campos[props.nome];
  const atual = Number.isFinite(valor) ? valor : 0;
  const nomeMinusculo = props.rotulo.toLowerCase();
  return (
    <div className="campo-f">
      <label htmlFor={c.id}>{props.rotulo} <small>{props.dica}</small></label>
      <div className={`stepper${c["aria-invalid"] ? " invalido" : ""}`}>
        <button type="button" aria-label={`Diminuir ${nomeMinusculo}`} disabled={atual <= 0}
          onClick={() => c.mudar(Math.max(0, atual - 1))}>
          <Minus size={22} aria-hidden />
        </button>
        <input id={c.id} inputMode="numeric" pattern="[0-9]*" autoComplete="off"
          aria-invalid={c["aria-invalid"]} aria-describedby={c["aria-describedby"]}
          value={Number.isFinite(valor) ? valor : ""}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); c.mudar(v === "" ? NaN : Math.min(100000, Number(v))); }}
          onBlur={() => !Number.isFinite(valor) && c.mudar(0)} />
        <button type="button" aria-label={`Aumentar ${nomeMinusculo}`} onClick={() => c.mudar(atual + 1)}>
          <Plus size={22} aria-hidden />
        </button>
      </div>
      {c.erro}
    </div>
  );
}

function Rodape({ msg, erroGeral, children }: { msg?: string; erroGeral?: string; children: ReactNode }) {
  return (
    <div className="cad-rodape">
      {erroGeral ? (
        <span className="cad-erro-geral" role="alert" tabIndex={-1}>{erroGeral}</span>
      ) : (
        <span className="cad-rodape-msg" aria-live="polite">{msg}</span>
      )}
      {children}
    </div>
  );
}

/* ---------------- Depois de cadastrar ---------------- */

function Concluido({ ficha, enviadas, falhas }: { ficha: FichaItem; enviadas: number; falhas: { nome: string; erro: string }[] }) {
  const navegar = useNavigate();
  const it = ficha.item;
  const est = it.categoria === "EST";
  const resumoFotos = enviadas === 0 && falhas.length === 0 ? "sem fotos por enquanto"
    : `${enviadas} ${enviadas === 1 ? "foto enviada" : "fotos enviadas"}`;
  return (
    <section className="cad-concluido" aria-labelledby="concluido-titulo">
      <div className="cad-concluido-topo">
        <FotoItem src={it.fotos[0]?.url ?? null} className="cad-concluido-foto" />
        <div>
          <h2 id="concluido-titulo">Item cadastrado: {it.codigo}</h2>
          <span>{it.nome} · {est ? "Estoque (EST)" : "MNT · Oracle"}</span>
        </div>
      </div>

      <ol className="cad-passos">
        <li className={falhas.length ? "pendente" : "feito"}>
          <span className="n">{falhas.length ? <TriangleAlert size={16} aria-hidden /> : <Check size={16} aria-hidden />}</span>
          <div>
            Cadastro e fotos
            <small>{resumoFotos}</small>
            {falhas.length > 0 && (
              <ul className="cad-falhas">
                {falhas.map((f, i) => <li key={i}>{f.nome}: {f.erro}</li>)}
              </ul>
            )}
          </div>
          {(falhas.length > 0 || enviadas === 0) && (
            <Link className="btn-ler sec" to={`/cadastro/${it.codigo}`}>Adicionar fotos</Link>
          )}
        </li>
        {est && (
          <li>
            <span className="n">2</span>
            <div>Inventário inicial<small>conte a prateleira e registre o saldo de partida</small></div>
            <Link className="btn-ler prim" to={`/itens/${it.codigo}?acao=inventario`}>
              <ClipboardCheck size={20} aria-hidden /> Registrar inventário
            </Link>
          </li>
        )}
        <li>
          <span className="n">{est ? 3 : 2}</span>
          <div>Etiqueta com QR Code<small>para colar na peça ou na prateleira</small></div>
          <Link className="btn-ler sec" to={`/cadastro/etiquetas?itens=${it.codigo}`}><Printer size={20} aria-hidden /> Imprimir etiqueta</Link>
        </li>
      </ol>

      <div className="cad-concluido-acoes">
        <button type="button" className="btn-ler sec" onClick={() => navegar("/cadastro/novo")}>
          <Plus size={20} aria-hidden /> Cadastrar outro item
        </button>
        <Link className="btn-ler sec" to={`/itens/${it.codigo}`}>Abrir ficha do item</Link>
      </div>
    </section>
  );
}
