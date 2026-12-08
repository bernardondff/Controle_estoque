import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Check, Copy, Lock, Plus, RefreshCw, Users } from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { useConsulta } from "../hooks/useConsulta";
import { NOME_PERFIL, useSessao, type Perfil } from "../sessao";
import { formatarDataHora } from "../util/formato";

interface UsuarioLista {
  id: string;
  nome: string;
  matricula: string;
  perfil: Perfil;
  ativo: boolean;
  senhaProvisoria: boolean;
  bloqueadoAte: string | null;
  ultimoAcesso: string | null;
}

interface RespostaUsuario { usuario: UsuarioLista; senhaProvisoria?: string }

const DESCRICAO_PERFIL: Record<Perfil, string> = {
  CONSULTA: "Vê saldo, fotos e histórico; lê códigos; exporta.",
  OPERADOR: "Tudo da Consulta e registra saída, entrada e inventário.",
  ADMIN: "Tudo do Operador; cadastra itens, estorna e gerencia usuários.",
};

function situacao(u: UsuarioLista): { texto: string; classe?: string } {
  if (!u.ativo) return { texto: "Desativado", classe: "des" };
  if (u.bloqueadoAte && new Date(u.bloqueadoAte) > new Date()) {
    return { texto: `Bloqueado até ${formatarDataHora(u.bloqueadoAte).slice(-5)}`, classe: "des" };
  }
  if (u.senhaProvisoria) return { texto: "Aguardando 1º acesso" };
  return { texto: "Ativo" };
}

type Dialogo =
  | { tipo: "novo" }
  | { tipo: "editar"; usuario: UsuarioLista }
  | { tipo: "senha"; usuario: UsuarioLista; senha: string; nova: boolean };

export function Usuarios() {
  const { pode, usuario: eu } = useSessao();
  const { dados, erro, carregando, recarregar } = useConsulta<UsuarioLista[]>(pode("ADMIN") ? "/usuarios" : null, 0);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);

  if (!pode("ADMIN")) {
    return (
      <>
        <h1 className="tela-titulo">Usuários</h1>
        <EstadoVazio icone={Lock} titulo="Só para Administrador">
          Peça ao responsável pelo almoxarifado para criar ou alterar acessos.
        </EstadoVazio>
      </>
    );
  }

  const ativos = dados?.filter((u) => u.ativo).length ?? 0;
  const desativados = (dados?.length ?? 0) - ativos;
  const fechar = () => setDialogo(null);
  const depoisDeSalvar = () => void recarregar();

  return (
    <>
      <div className="usuarios-topo">
        <h1 className="tela-titulo">Usuários</h1>
        {dados && (
          <span className="usuarios-conta">
            {ativos} {ativos === 1 ? "ativo" : "ativos"}{desativados > 0 && ` · ${desativados} ${desativados === 1 ? "desativado" : "desativados"}`}
          </span>
        )}
        <button type="button" className="btn-ler prim usuarios-novo" onClick={() => setDialogo({ tipo: "novo" })}>
          <Plus size={20} aria-hidden />Novo usuário
        </button>
      </div>

      {carregando && !dados ? (
        <div className="ficha-carregando" aria-busy="true" aria-label="Carregando usuários" />
      ) : erro && !dados ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar os usuários">
          {erro}{" "}
          <button type="button" className="link" onClick={() => void recarregar()}>Tentar de novo</button>
        </EstadoVazio>
      ) : !dados?.length ? (
        <EstadoVazio icone={Users} titulo="Nenhum usuário">Crie o primeiro usuário em “Novo usuário”.</EstadoVazio>
      ) : (
        <>
          <div className="tabela-moldura usuarios-tabela">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col">Nome</th>
                  <th scope="col">Matrícula</th>
                  <th scope="col">Perfil</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Último acesso</th>
                  <th scope="col"><span className="so-leitor-tela">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {dados.map((u) => {
                  const s = situacao(u);
                  return (
                    <tr key={u.id} className={u.ativo ? undefined : "desativado"}>
                      <td>{u.nome}{u.id === eu?.id && <span className="voce"> (você)</span>}</td>
                      <td>{u.matricula}</td>
                      <td><span className={`perfil-pilula${u.perfil === "ADMIN" ? " adm" : ""}`}>{NOME_PERFIL[u.perfil]}</span></td>
                      <td className={`situacao-u ${s.classe ?? ""}`}>{s.texto}</td>
                      <td className="suave">{u.ultimoAcesso ? formatarDataHora(u.ultimoAcesso) : "—"}</td>
                      <td>
                        <button type="button" className="link" onClick={() => setDialogo({ tipo: "editar", usuario: u })} aria-label={`Editar ${u.nome}`}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="usuarios-lista">
            {dados.map((u) => {
              const s = situacao(u);
              return (
                <li key={u.id} className={u.ativo ? undefined : "desativado"}>
                  <button type="button" onClick={() => setDialogo({ tipo: "editar", usuario: u })} aria-label={`Editar ${u.nome}`}>
                    <b>{u.nome}{u.id === eu?.id && <span className="voce"> (você)</span>}</b>
                    <span className={`perfil-pilula${u.perfil === "ADMIN" ? " adm" : ""}`}>{NOME_PERFIL[u.perfil]}</span>
                    <span className={`l2 ${s.classe ?? ""}`}>
                      {u.matricula} · {u.ativo && !u.senhaProvisoria && s.texto === "Ativo"
                        ? `último acesso ${u.ultimoAcesso ? formatarDataHora(u.ultimoAcesso) : "—"}`
                        : s.texto.toLowerCase()}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <p className="nota-usuarios">Usuários nunca são apagados: as movimentações guardam quem fez. Quem sai da equipe é desativado.</p>

      {dialogo?.tipo === "novo" && (
        <DialogoNovo
          aoFechar={fechar}
          aoCriar={(r) => { depoisDeSalvar(); setDialogo({ tipo: "senha", usuario: r.usuario, senha: r.senhaProvisoria!, nova: true }); }}
        />
      )}
      {dialogo?.tipo === "editar" && (
        <DialogoEditar
          usuario={dialogo.usuario}
          ehVoce={dialogo.usuario.id === eu?.id}
          aoFechar={fechar}
          aoSalvar={depoisDeSalvar}
          aoRedefinir={(r) => { depoisDeSalvar(); setDialogo({ tipo: "senha", usuario: r.usuario, senha: r.senhaProvisoria!, nova: false }); }}
        />
      )}
      {dialogo?.tipo === "senha" && <DialogoSenha {...dialogo} aoFechar={fechar} />}
    </>
  );
}

/* ---------------- Diálogos ---------------- */

function Modal({ titulo, aoFechar, children }: { titulo: string; aoFechar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-labelledby="modal-titulo" onClose={aoFechar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="modal-corpo">
        <h2 id="modal-titulo">{titulo}</h2>
        {children}
      </div>
    </dialog>
  );
}

type Erros = Partial<Record<"nome" | "matricula" | "perfil", string>>;

function mensagemErro(err: unknown, setErros: (e: Erros) => void, setGeral: (m: string) => void) {
  if (err instanceof ErroApi) {
    const campos = (err.dados as { campos?: Erros } | undefined)?.campos;
    if (campos && (campos.nome || campos.matricula || campos.perfil)) return setErros(campos);
    return setGeral(err.message);
  }
  setGeral("Erro inesperado. Tente de novo.");
}

function EscolhaPerfil({ valor, aoMudar, bloqueado }: { valor: Perfil | ""; aoMudar: (p: Perfil) => void; bloqueado?: boolean }) {
  return (
    <fieldset className="perfis" disabled={bloqueado}>
      <legend>Perfil</legend>
      {(Object.keys(NOME_PERFIL) as Perfil[]).map((p) => (
        <label key={p} className={valor === p ? "sel" : undefined}>
          <input type="radio" name="perfil" value={p} checked={valor === p} onChange={() => aoMudar(p)} />
          <span>
            <b>{NOME_PERFIL[p]}</b>
            <span>{DESCRICAO_PERFIL[p]}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function DialogoNovo({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (r: RespostaUsuario) => void }) {
  const [nome, setNome] = useState("");
  const [matricula, setMatricula] = useState("");
  const [perfil, setPerfil] = useState<Perfil | "">("");
  const [erros, setErros] = useState<Erros>({});
  const [geral, setGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const local: Erros = {};
    if (nome.trim().length < 2) local.nome = "Informe o nome completo.";
    if (!matricula.trim()) local.matricula = "Informe a matrícula.";
    if (!perfil) local.perfil = "Escolha o perfil.";
    if (Object.keys(local).length) return setErros(local);
    setEnviando(true);
    try {
      aoCriar(await api<RespostaUsuario>("/usuarios", { method: "POST", body: JSON.stringify({ nome, matricula, perfil }) }));
    } catch (err) {
      mensagemErro(err, setErros, setGeral);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Novo usuário" aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate className="modal-form">
        {geral && <p className="acesso-erro" role="alert">{geral}</p>}
        <div className="campo-f">
          <label htmlFor="u-nome">Nome</label>
          <input id="u-nome" className="inp" autoComplete="off" maxLength={80} value={nome} aria-invalid={!!erros.nome}
            onChange={(e) => { setNome(e.target.value); setErros({ ...erros, nome: undefined }); }} autoFocus />
          {erros.nome && <p className="erro-campo">{erros.nome}</p>}
        </div>
        <div className="campo-f">
          <label htmlFor="u-matricula">Matrícula</label>
          <input id="u-matricula" className="inp" autoComplete="off" autoCapitalize="characters" maxLength={20} value={matricula}
            aria-invalid={!!erros.matricula} onChange={(e) => { setMatricula(e.target.value); setErros({ ...erros, matricula: undefined }); }} />
          {erros.matricula && <p className="erro-campo">{erros.matricula}</p>}
        </div>
        <EscolhaPerfil valor={perfil} aoMudar={(p) => { setPerfil(p); setErros({ ...erros, perfil: undefined }); }} />
        {erros.perfil && <p className="erro-campo">{erros.perfil}</p>}
        <div className="modal-botoes">
          <button type="button" className="btn-ler sec" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn-ler prim" disabled={enviando}>{enviando ? "Criando…" : "Criar e gerar senha"}</button>
        </div>
      </form>
    </Modal>
  );
}

function DialogoEditar({
  usuario, ehVoce, aoFechar, aoSalvar, aoRedefinir,
}: {
  usuario: UsuarioLista; ehVoce: boolean; aoFechar: () => void; aoSalvar: () => void; aoRedefinir: (r: RespostaUsuario) => void;
}) {
  const avisar = useAvisar();
  const [nome, setNome] = useState(usuario.nome);
  const [perfil, setPerfil] = useState<Perfil | "">(usuario.perfil);
  const [erros, setErros] = useState<Erros>({});
  const [geral, setGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmar, setConfirmar] = useState<"senha" | "desativar" | null>(null);

  async function chamar(caminho: string, init: RequestInit, sucesso: (r: RespostaUsuario) => void) {
    setEnviando(true);
    setGeral(null);
    try {
      sucesso(await api<RespostaUsuario>(caminho, init));
    } catch (err) {
      mensagemErro(err, setErros, setGeral);
    } finally {
      setEnviando(false);
      setConfirmar(null);
    }
  }

  function salvar(e: FormEvent) {
    e.preventDefault();
    if (nome.trim().length < 2) return setErros({ nome: "Informe o nome completo." });
    void chamar(`/usuarios/${usuario.id}`, { method: "PATCH", body: JSON.stringify({ nome, perfil }) }, () => {
      avisar({ tipo: "sucesso", titulo: "Usuário atualizado", texto: `${nome.trim()} · ${NOME_PERFIL[perfil as Perfil]}` });
      aoSalvar();
      aoFechar();
    });
  }

  function alternarAtivo() {
    if (usuario.ativo && confirmar !== "desativar") return setConfirmar("desativar");
    void chamar(`/usuarios/${usuario.id}`, { method: "PATCH", body: JSON.stringify({ ativo: !usuario.ativo }) }, () => {
      avisar({ tipo: "sucesso", titulo: usuario.ativo ? "Usuário desativado" : "Usuário reativado", texto: usuario.nome });
      aoSalvar();
      aoFechar();
    });
  }

  function redefinir() {
    if (confirmar !== "senha") return setConfirmar("senha");
    void chamar(`/usuarios/${usuario.id}/redefinir-senha`, { method: "POST" }, aoRedefinir);
  }

  return (
    <Modal titulo={`Editar ${usuario.nome}`} aoFechar={aoFechar}>
      <form onSubmit={salvar} noValidate className="modal-form">
        {geral && <p className="acesso-erro" role="alert">{geral}</p>}
        <p className="modal-info">Matrícula {usuario.matricula}{usuario.ultimoAcesso && ` · último acesso ${formatarDataHora(usuario.ultimoAcesso)}`}</p>
        <div className="campo-f">
          <label htmlFor="u-nome">Nome</label>
          <input id="u-nome" className="inp" autoComplete="off" maxLength={80} value={nome} aria-invalid={!!erros.nome}
            onChange={(e) => { setNome(e.target.value); setErros({}); }} />
          {erros.nome && <p className="erro-campo">{erros.nome}</p>}
        </div>
        <EscolhaPerfil valor={perfil} aoMudar={setPerfil} bloqueado={ehVoce} />
        {ehVoce && <p className="modal-info">Você não pode alterar o próprio perfil nem se desativar.</p>}

        {!ehVoce && (
          <div className="modal-acoes">
            <div>
              <button type="button" className="btn-ler sec" onClick={redefinir} disabled={enviando || !usuario.ativo}>
                {confirmar === "senha" ? "Confirmar: gerar nova senha" : "Redefinir senha"}
              </button>
              <small>{confirmar === "senha" ? "A senha atual deixa de valer e a pessoa sai de todos os aparelhos." : "Gera uma senha provisória e desbloqueia."}</small>
            </div>
            <div>
              <button type="button" className={`btn-ler sec${usuario.ativo ? " perigo" : ""}`} onClick={alternarAtivo} disabled={enviando}>
                {usuario.ativo ? (confirmar === "desativar" ? "Confirmar desativação" : "Desativar usuário") : "Reativar usuário"}
              </button>
              <small>{usuario.ativo ? "A pessoa sai na hora e não consegue mais entrar. O histórico continua." : "Volta a poder entrar com a senha que já tinha."}</small>
            </div>
          </div>
        )}

        <div className="modal-botoes">
          <button type="button" className="btn-ler sec" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn-ler prim" disabled={enviando}>Salvar</button>
        </div>
      </form>
    </Modal>
  );
}

function DialogoSenha({ usuario, senha, nova, aoFechar }: { usuario: UsuarioLista; senha: string; nova: boolean; aoFechar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(senha);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <Modal titulo={nova ? "Usuário criado" : "Senha redefinida"} aoFechar={aoFechar}>
      <p className="modal-texto">
        Passe esta senha provisória para <b>{usuario.nome}</b> (matrícula {usuario.matricula}). Ela só aparece agora; no
        primeiro acesso a pessoa cria a própria senha.
      </p>
      <div className="provisoria">
        <code aria-label={`Senha provisória: ${senha.split("").join(" ")}`}>{senha}</code>
        <button type="button" className="btn-ler sec" onClick={() => void copiar()}>
          {copiado ? <Check size={20} aria-hidden /> : <Copy size={20} aria-hidden />}
          {copiado ? "Copiada" : "Copiar"}
        </button>
      </div>
      <div className="modal-botoes">
        <button type="button" className="btn-ler prim" onClick={aoFechar} autoFocus>Concluir</button>
      </div>
    </Modal>
  );
}
