import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Pencil, Plus, Power, RefreshCw, Warehouse } from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { useAlmoxarifados } from "../indicadores";
import { useSessao } from "../sessao";
import { EstadoVazio } from "../componentes/EstadoVazio";
import type { Almoxarifado } from "../tipos";

/*
 * Almoxarifados — locais de estoque (RF20). Só o Administrador cria, renomeia e desativa.
 * Desativar só vale para local vazio e sem pedidos pendentes (a API confere).
 */
export function Almoxarifados() {
  const { pode } = useSessao();
  const { lista, recarregar } = useAlmoxarifados();

  if (!pode("ADMIN")) {
    return (
      <EstadoVazio icone={Warehouse} titulo="Só o Administrador gerencia almoxarifados">
        O saldo de cada almoxarifado aparece na <Link to="/">lista de estoque</Link> e na ficha do item.
      </EstadoVazio>
    );
  }

  return (
    <>
      <h1 className="tela-titulo">Almoxarifados</h1>
      <p className="tela-sub">Locais de estoque: almoxarifado central, bases regionais, veículos de equipe. Cada um tem saldo próprio; peças passam de um para outro por transferência.</p>

      <NovoAlmoxarifado aoCriar={recarregar} />

      {!lista ? (
        <p className="hist-carregando" role="status">Carregando…</p>
      ) : lista.length === 0 ? (
        <EstadoVazio icone={RefreshCw} titulo="Nenhum almoxarifado">Recarregue a página.</EstadoVazio>
      ) : (
        <ul className="almox-lista">
          {lista.map((a) => <LinhaAlmox key={a.id} a={a} aoMudar={recarregar} />)}
        </ul>
      )}
    </>
  );
}

function NovoAlmoxarifado({ aoCriar }: { aoCriar: () => void }) {
  const avisar = useAvisar();
  const id = useId();
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function criar(ev: FormEvent) {
    ev.preventDefault();
    if (nome.trim().length < 2) return setErro("Informe o nome do almoxarifado (pelo menos 2 caracteres).");
    setEnviando(true);
    try {
      const a = await api<Almoxarifado>("/almoxarifados", { method: "POST", body: JSON.stringify({ nome }) });
      avisar({ tipo: "sucesso", titulo: "Almoxarifado criado", texto: a.nome });
      setNome("");
      aoCriar();
    } catch (e) {
      const campos = e instanceof ErroApi ? (e.dados as { campos?: Record<string, string> })?.campos : undefined;
      setErro(campos?.nome ?? (e instanceof Error ? e.message : "Erro inesperado."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="almox-novo" onSubmit={criar} noValidate>
      <div className="campo-f">
        <label htmlFor={id}>Novo almoxarifado</label>
        <input id={id} className="inp" maxLength={60} autoComplete="off" placeholder="Ex.: Veículo — Equipe Norte" value={nome}
          aria-invalid={!!erro} aria-describedby={erro ? `${id}-erro` : undefined}
          onChange={(e) => { setNome(e.target.value); setErro(null); }} />
        {erro && <p className="erro-campo" id={`${id}-erro`} role="alert">{erro}</p>}
      </div>
      <button type="submit" className="btn-ler prim" disabled={enviando}>
        <Plus size={20} aria-hidden /> {enviando ? "Criando…" : "Adicionar"}
      </button>
    </form>
  );
}

function LinhaAlmox({ a, aoMudar }: { a: Almoxarifado; aoMudar: () => void }) {
  const avisar = useAvisar();
  const id = useId();
  const [editando, setEditando] = useState(false);
  const [nome, setNome] = useState(a.nome);
  const [enviando, setEnviando] = useState(false);

  async function salvar(dados: { nome?: string; ativo?: boolean }, sucesso: string) {
    setEnviando(true);
    try {
      await api(`/almoxarifados/${a.id}`, { method: "PATCH", body: JSON.stringify(dados) });
      avisar({ tipo: "sucesso", titulo: sucesso, texto: dados.nome ?? a.nome });
      setEditando(false);
      aoMudar();
      avisarEstoqueMudou();
    } catch (e) {
      avisar({ tipo: "erro", titulo: "Não foi alterado", texto: e instanceof Error ? e.message : "Erro inesperado." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li className={a.ativo ? "almox" : "almox inativo"}>
      {editando ? (
        <form className="almox-editar" onSubmit={(e) => { e.preventDefault(); void salvar({ nome }, "Nome alterado"); }}>
          <label htmlFor={id} className="sr-only">Nome do almoxarifado</label>
          <input id={id} className="inp" maxLength={60} value={nome} autoFocus onChange={(e) => setNome(e.target.value)} />
          <button type="button" className="btn-ler sec" onClick={() => { setNome(a.nome); setEditando(false); }}>Cancelar</button>
          <button type="submit" className="btn-ler prim" disabled={enviando || nome.trim().length < 2}>Salvar</button>
        </form>
      ) : (
        <>
          <div className="almox-nome">
            <b>{a.nome}</b>
            <span className="cod">{a.id}</span>
            {!a.ativo && <span className="pilula p-inativo">Desativado</span>}
          </div>
          <div className="almox-num">
            <b>{a.unidades}</b> un.
            {a.reservado > 0 && <small> · {a.reservado} reservado</small>}
          </div>
          <div className="almox-acoes">
            <Link className="link" to={`/?almoxarifado=${a.id}`}>Ver estoque</Link>
            <button type="button" className="btn-icone" aria-label={`Renomear ${a.nome}`} title="Renomear" onClick={() => setEditando(true)}>
              <Pencil size={18} aria-hidden />
            </button>
            <button type="button" className="btn-ler sec" disabled={enviando}
              onClick={() => void salvar({ ativo: !a.ativo }, a.ativo ? "Almoxarifado desativado" : "Almoxarifado reativado")}>
              <Power size={18} aria-hidden /> {a.ativo ? "Desativar" : "Reativar"}
            </button>
          </div>
        </>
      )}
    </li>
  );
}
