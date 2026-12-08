import { useState, type FormEvent, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import { Logo } from "../componentes/Logo";
import { CampoSenha } from "../componentes/CampoSenha";
import { RegrasSenha, regrasSenha } from "../componentes/RegrasSenha";
import { useSessao, type Usuario } from "../sessao";

// Moldura das telas de acesso: faixa da marca e cartão central.
function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="acesso">
      <div className="acesso-faixa" aria-hidden />
      <main className="acesso-cx">
        <div className="acesso-marca">
          <Logo />
          <span className="produto">Almoxarifado<small>Telemetria</small></span>
        </div>
        {children}
      </main>
    </div>
  );
}

function Erro({ mensagem }: { mensagem: string | null }) {
  if (!mensagem) return null;
  return (
    <p className="acesso-erro" role="alert">
      <TriangleAlert size={20} aria-hidden />
      {mensagem}
    </p>
  );
}

export function Entrar({ aviso }: { aviso?: string }) {
  const { entrar } = useSessao();
  const [matricula, setMatricula] = useState("");
  const [senha, setSenha] = useState("");
  const [manter, setManter] = useState(true);
  const [erro, setErro] = useState<string | null>(aviso ?? null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!matricula.trim() || !senha) {
      setErro("Informe a matrícula e a senha.");
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      await entrar(matricula, senha, manter);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível entrar.");
      setSenha("");
      setEnviando(false);
    }
  }

  return (
    <Moldura>
      <form className="acesso-cartao" onSubmit={enviar} noValidate>
        <h1>Entrar</h1>
        <p className="acesso-sub">Use sua matrícula e a senha que o administrador do almoxarifado passou.</p>
        <Erro mensagem={erro} />
        <div className="campo-f">
          <label htmlFor="matricula">Matrícula</label>
          <input id="matricula" className="inp" autoComplete="username" autoCapitalize="characters" spellCheck={false}
            value={matricula} onChange={(e) => setMatricula(e.target.value)} autoFocus />
        </div>
        <div className="campo-f">
          <label htmlFor="senha">Senha</label>
          <CampoSenha id="senha" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        </div>
        <label className="marcar">
          <input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} />
          Manter conectado neste aparelho
        </label>
        <button type="submit" className="confirmar" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
        <p className="acesso-ajuda">Esqueceu a senha ou foi bloqueado? Fale com o administrador do almoxarifado.</p>
      </form>
    </Moldura>
  );
}

/** Formulário de senha nova: primeiro acesso (sem senha atual) ou troca pelo menu (com senha atual). */
export function FormSenhaNova({ usuario, pedirAtual, aoConcluir }: { usuario: Usuario; pedirAtual: boolean; aoConcluir?: () => void }) {
  const { criarSenha } = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const regras = regrasSenha(nova, repetida, usuario.matricula);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (pedirAtual && !atual) return setErro("Informe a senha atual.");
    if (!regras.every((r) => r.ok)) return setErro("A senha nova ainda não cumpre as regras abaixo do campo.");
    setEnviando(true);
    setErro(null);
    try {
      await criarSenha(nova, pedirAtual ? atual : undefined);
      aoConcluir?.();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar a senha.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-senha" onSubmit={enviar} noValidate>
      {/* ajuda o gerenciador de senhas a associar a senha à matrícula */}
      <input type="text" autoComplete="username" value={usuario.matricula} readOnly hidden />
      <Erro mensagem={erro} />
      {pedirAtual && (
        <div className="campo-f">
          <label htmlFor="senha-atual">Senha atual</label>
          <CampoSenha id="senha-atual" autoComplete="current-password" value={atual} onChange={(e) => setAtual(e.target.value)} />
        </div>
      )}
      <div className="campo-f">
        <label htmlFor="senha-nova">Nova senha</label>
        <CampoSenha id="senha-nova" autoComplete="new-password" value={nova} onChange={(e) => setNova(e.target.value)} autoFocus={!pedirAtual} />
      </div>
      <div className="campo-f">
        <label htmlFor="senha-repetida">Repita a nova senha</label>
        <CampoSenha id="senha-repetida" autoComplete="new-password" value={repetida} onChange={(e) => setRepetida(e.target.value)} />
      </div>
      <RegrasSenha regras={regras} />
      <button type="submit" className="confirmar" disabled={enviando}>
        {enviando ? "Salvando…" : pedirAtual ? "Salvar nova senha" : "Salvar e entrar"}
      </button>
    </form>
  );
}

export function CriarSenha({ usuario }: { usuario: Usuario }) {
  const { sair } = useSessao();
  return (
    <Moldura>
      <div className="acesso-cartao">
        <h1>Crie sua senha</h1>
        <p className="acesso-sub">Olá, {usuario.nome}. A senha provisória vale só para este primeiro acesso.</p>
        <FormSenhaNova usuario={usuario} pedirAtual={false} />
        <p className="acesso-ajuda">
          Não é você?{" "}
          <button type="button" className="link" onClick={() => void sair()}>Sair</button>
        </p>
      </div>
    </Moldura>
  );
}

export function Carregando() {
  return (
    <Moldura>
      <div className="acesso-cartao acesso-carregando" aria-busy="true" aria-label="Verificando o login" />
    </Moldura>
  );
}

export function FalhaConexao({ mensagem }: { mensagem: string }) {
  const { recarregar } = useSessao();
  return (
    <Moldura>
      <div className="acesso-cartao">
        <h1>Sem conexão com o sistema</h1>
        <Erro mensagem={mensagem} />
        <button type="button" className="confirmar" onClick={() => void recarregar()}>Tentar de novo</button>
      </div>
    </Moldura>
  );
}
