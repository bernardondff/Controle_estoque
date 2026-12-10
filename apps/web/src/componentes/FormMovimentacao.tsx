import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowRight, Hourglass, Minus, Plus, TriangleAlert, Wrench } from "lucide-react";
import { api, ErroApi } from "../api";
import { avisarNivel, useAvisar } from "../avisos";
import { MOTIVOS_ENTRADA, MOTIVOS_SAIDA, MOTIVOS_TRANSFERENCIA } from "../constantes";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { useOSAtiva } from "../osAtiva";
import { useSessao } from "../sessao";
import type { RespostaSaldo, SaldoLocal } from "../tipos";
import { FotoItem } from "./FotoItem";

export type TipoMov = "SAIDA" | "ENTRADA" | "TRANSFERENCIA" | "INVENTARIO";

const ROTULO_TIPO: Record<TipoMov, string> = { SAIDA: "Saída", ENTRADA: "Entrada", TRANSFERENCIA: "Transferir", INVENTARIO: "Inventário" };
const ACAO: Record<TipoMov, string> = {
  SAIDA: "Registrar saída", ENTRADA: "Registrar entrada", TRANSFERENCIA: "Registrar transferência", INVENTARIO: "Registrar inventário",
};
const FEITO: Record<TipoMov, string> = {
  SAIDA: "Saída registrada", ENTRADA: "Entrada registrada", TRANSFERENCIA: "Transferência registrada", INVENTARIO: "Inventário registrado",
};
const MOTIVOS: Record<Exclude<TipoMov, "INVENTARIO">, readonly string[]> = {
  SAIDA: MOTIVOS_SAIDA, ENTRADA: MOTIVOS_ENTRADA, TRANSFERENCIA: MOTIVOS_TRANSFERENCIA,
};

type Campo = "almoxarifado" | "destino" | "quantidade" | "estacao" | "os" | "motivo" | "observacao";
type Erros = Partial<Record<Campo, string>>;
const ORDEM_CAMPOS: Campo[] = ["almoxarifado", "destino", "quantidade", "estacao", "os", "motivo", "observacao"];
const ID_CAMPO: Record<Campo, string> = {
  almoxarifado: "almox", destino: "destino", quantidade: "qtd", estacao: "estacao", os: "os", motivo: "motivo", observacao: "obs",
};

const CHAVE_ALMOX = "almox.ultimoAlmoxarifado";

interface Props {
  item: {
    codigo: string;
    nome: string;
    foto: string | null;
    estoqueMinimo: number;
    pontoReposicao: number;
    exigeAprovacao: boolean;
    /** Saldo por almoxarifado (os ativos aparecem mesmo com zero). */
    locais: SaldoLocal[];
  };
  /** Aba aberta ao entrar (ex.: Inventário, vindo de "Registrar inventário" no cadastro). */
  tipoInicial?: TipoMov;
}

/** Almoxarifado inicial: o último usado neste aparelho, se ainda ativo; senão o central; senão o primeiro. */
function almoxInicial(ativos: SaldoLocal[]): string {
  const ultimo = localStorage.getItem(CHAVE_ALMOX);
  return (
    ativos.find((l) => l.almoxarifadoId === ultimo)?.almoxarifadoId ??
    ativos.find((l) => l.almoxarifadoId === "central")?.almoxarifadoId ??
    ativos[0]?.almoxarifadoId ??
    ""
  );
}

/*
 * Formulário de Saída / Entrada / Transferir / Inventário da ficha (CLAUDE.md §8 + atualização Storeroom).
 * O back-end valida tudo de novo (RN01–RN18); aqui a validação só poupa uma ida ao servidor.
 * No celular, o rodapé com miniatura + nome + código + botão fica fixo no lugar da barra de navegação.
 */
export function FormMovimentacao({ item, tipoInicial = "SAIDA" }: Props) {
  const avisar = useAvisar();
  const { pode } = useSessao();
  const { osAtiva, usarOS } = useOSAtiva();
  const ativos = item.locais.filter((l) => l.ativo);
  const [tipo, setTipo] = useState<TipoMov>(tipoInicial);
  const [almox, setAlmox] = useState(() => almoxInicial(ativos));
  const [destino, setDestino] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  const [estacao, setEstacao] = useState("");
  const [os, setOs] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);

  const local = ativos.find((l) => l.almoxarifadoId === almox);
  const saldoLocal = local?.saldo ?? 0;
  const disponivel = local?.disponivel ?? 0;
  const reservado = local?.reservado ?? 0;
  const opcoesDestino = ativos.filter((l) => l.almoxarifadoId !== almox);
  const variosLocais = ativos.length > 1;

  // RN11: o que fica aguardando aprovação (o back-end decide de novo).
  const pendente =
    !pode("ADMIN") && (tipo === "INVENTARIO" || ((tipo === "SAIDA" || tipo === "TRANSFERENCIA") && item.exigeAprovacao));

  // Inventário começa com o saldo do almoxarifado escolhido e acompanha a troca de almoxarifado;
  // saída/entrada/transferência começam em 1. Saída com uma OS em uso: estação, OS e motivo vêm da OS.
  useEffect(() => {
    setQuantidade(tipo === "INVENTARIO" ? saldoLocal : 1);
    if (tipo === "SAIDA" && osAtiva) {
      setEstacao(osAtiva.estacao);
      setOs(osAtiva.numero);
      setMotivo((MOTIVOS_SAIDA as readonly string[]).includes(osAtiva.motivo) ? osAtiva.motivo : "");
    } else {
      setMotivo("");
    }
    setErros({});
  }, [tipo, osAtiva?.numero]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (tipo === "INVENTARIO") setQuantidade(saldoLocal);
  }, [almox]); // eslint-disable-line react-hooks/exhaustive-deps

  // Destino sugerido: na transferência, o primeiro outro almoxarifado; nunca igual à origem.
  useEffect(() => {
    if (tipo !== "TRANSFERENCIA") return;
    if (!destino || destino === almox) setDestino(opcoesDestino[0]?.almoxarifadoId ?? "");
  }, [tipo, almox]); // eslint-disable-line react-hooks/exhaustive-deps

  const minimo = tipo === "INVENTARIO" ? 0 : 1; // RN10
  const tiraDoLocal = tipo === "SAIDA" || tipo === "TRANSFERENCIA";
  const insuficiente = tiraDoLocal && quantidade > disponivel; // RN01 + RN12 (o back-end valida de novo)
  const semDestino = tipo === "TRANSFERENCIA" && opcoesDestino.length === 0;

  function escolherAlmox(id: string) {
    setAlmox(id);
    localStorage.setItem(CHAVE_ALMOX, id);
    limparErro("almoxarifado");
  }

  function ajustar(n: number) {
    setQuantidade((q) => Math.max(minimo, (Number.isFinite(q) ? q : minimo) + n));
    limparErro("quantidade");
  }

  function limparErro(campo: Campo) {
    setErros((e) => (e[campo] ? { ...e, [campo]: undefined } : e));
  }

  function validar(): Erros {
    const e: Erros = {};
    if (!almox) e.almoxarifado = "Escolha o almoxarifado.";
    if (tipo === "TRANSFERENCIA") {
      if (!destino) e.destino = "Escolha o almoxarifado de destino.";
      else if (destino === almox) e.destino = "O destino precisa ser diferente da origem.";
    }
    if (!Number.isFinite(quantidade) || quantidade < minimo) {
      e.quantidade = tipo === "INVENTARIO" ? "Informe a quantidade contada (0 ou mais)." : "A quantidade deve ser maior que zero.";
    }
    if (tipo === "SAIDA") {
      if (!estacao.trim()) e.estacao = "Informe a estação ou o cliente de destino.";
      if (!os.trim()) e.os = "Informe o nº da OS ou do chamado.";
    }
    if (tipo !== "INVENTARIO" && !motivo) e.motivo = "Escolha o motivo.";
    return e;
  }

  function mostrarErros(e: Erros) {
    setErros(e);
    const primeiro = ORDEM_CAMPOS.find((c) => e[c]);
    if (primeiro) document.getElementById(ID_CAMPO[primeiro])?.focus();
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (enviandoRef.current || insuficiente || semDestino) return;
    const e = validar();
    if (Object.keys(e).length) return mostrarErros(e);

    enviandoRef.current = true;
    setEnviando(true);
    try {
      const r = await api<RespostaSaldo>("/movimentacoes", {
        method: "POST",
        body: JSON.stringify({
          item: item.codigo,
          tipo,
          quantidade,
          almoxarifado: almox,
          ...(tipo === "TRANSFERENCIA" ? { destino, motivo } : {}),
          ...(tipo === "SAIDA" || tipo === "ENTRADA" ? { estacao, os, motivo } : {}),
          observacao,
        }),
      });
      avisarSucesso(r);
      setQuantidade(tipo === "INVENTARIO" ? (r.pendente ? saldoLocal : r.saldoAlmoxarifado) : 1);
      if (!(tipo === "SAIDA" && osAtiva && os === osAtiva.numero)) {
        // Com a OS em uso, os campos ficam para a próxima peça da mesma OS.
        setEstacao("");
        setOs("");
        setMotivo("");
      }
      setObservacao("");
      setErros({});
      avisarEstoqueMudou();
    } catch (err) {
      tratarErro(err);
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  function avisarSucesso(r: RespostaSaldo) {
    const m = r.movimentacao;
    const onde = variosLocais ? ` em ${m.almoxarifado.nome}` : "";
    if (r.pendente) {
      const texto =
        tipo === "INVENTARIO"
          ? `${item.nome} (${item.codigo}) · contagem ${m.quantidade}${onde}. O saldo muda quando o Administrador aprovar.`
          : `${m.quantidade} × ${item.nome} (${item.codigo}) reservado${onde}. O saldo muda quando o Administrador aprovar.`;
      avisar({ tipo: "pendente", titulo: "Enviado para aprovação", texto });
      return;
    }
    const texto =
      tipo === "INVENTARIO"
        ? `${item.nome} (${item.codigo}) · contagem ${m.quantidade}${onde}, diferença ${sinal(m.saldoPosterior - m.saldoAnterior)} · saldo total ${r.saldo}`
        : tipo === "TRANSFERENCIA"
          ? `${m.quantidade} × ${item.nome} (${item.codigo}) · ${m.almoxarifado.nome} → ${m.almoxarifadoDestino?.nome}`
          : `${m.quantidade} × ${item.nome} (${item.codigo})${onde} · saldo total ${r.saldo}`;
    avisar({ tipo: "sucesso", titulo: FEITO[tipo], texto });
    avisarNivel(avisar, r.alerta, item, r.saldo);
  }

  function tratarErro(err: unknown) {
    if (err instanceof ErroApi) {
      const corpo = err.dados as { campos?: Record<string, string> } | undefined;
      if (err.status === 400 && corpo?.campos) {
        const e: Erros = {};
        for (const c of ORDEM_CAMPOS) if (corpo.campos[c]) e[c] = corpo.campos[c];
        if (Object.keys(e).length) return mostrarErros(e);
      }
      if (err.status === 409) {
        // Saldo mudou em outro aparelho: atualiza a ficha; o aviso de disponível aparece com o valor novo.
        avisarEstoqueMudou();
      }
      avisar({ tipo: "erro", titulo: "Não foi registrado", texto: err.message });
      return;
    }
    avisar({ tipo: "erro", titulo: "Não foi registrado", texto: "Erro inesperado. Tente de novo." });
  }

  const propsErro = (c: Campo) =>
    erros[c] ? { "aria-invalid": true as const, "aria-describedby": `erro-${ID_CAMPO[c]}` } : {};
  const MsgErro = ({ c }: { c: Campo }) =>
    erros[c] ? <p className="erro-campo" id={`erro-${ID_CAMPO[c]}`}>{erros[c]}</p> : null;

  const rotuloLocal = (l: SaldoLocal) =>
    l.reservado > 0 ? `${l.nome} — ${l.disponivel} disponíve${l.disponivel === 1 ? "l" : "is"} (${l.reservado} reservado)` : `${l.nome} — ${l.saldo} un.`;

  return (
    <section className="mov" aria-label="Registrar movimentação">
      <div className="segmento seg-4" role="group" aria-label="Tipo de movimentação">
        {(Object.keys(ROTULO_TIPO) as TipoMov[]).map((t) => (
          <button key={t} type="button" className={t === "SAIDA" ? "saida" : undefined} aria-pressed={tipo === t} onClick={() => setTipo(t)}>
            {ROTULO_TIPO[t]}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} noValidate>
        {(variosLocais || tipo === "TRANSFERENCIA") && (
          <div className={tipo === "TRANSFERENCIA" ? "duas mov-locais" : undefined}>
            <div className="campo-f">
              <label htmlFor="almox">{tipo === "TRANSFERENCIA" ? "De (origem)" : "Almoxarifado"}</label>
              <select id="almox" className="inp" {...propsErro("almoxarifado")} value={almox} onChange={(e) => escolherAlmox(e.target.value)}>
                {!almox && <option value="" disabled>Selecione</option>}
                {ativos.map((l) => <option key={l.almoxarifadoId} value={l.almoxarifadoId}>{rotuloLocal(l)}</option>)}
              </select>
              <MsgErro c="almoxarifado" />
            </div>
            {tipo === "TRANSFERENCIA" && !semDestino && (
              <div className="campo-f">
                <label htmlFor="destino">Para (destino)</label>
                <select id="destino" className="inp" {...propsErro("destino")} value={destino}
                  onChange={(e) => { setDestino(e.target.value); limparErro("destino"); }}>
                  {!destino && <option value="" disabled>Selecione</option>}
                  {opcoesDestino.map((l) => <option key={l.almoxarifadoId} value={l.almoxarifadoId}>{l.nome} — {l.saldo} un.</option>)}
                </select>
                <MsgErro c="destino" />
              </div>
            )}
          </div>
        )}

        {semDestino ? (
          <p className="aviso-saldo" role="alert">
            <TriangleAlert size={18} aria-hidden />
            <span>
              Só há um almoxarifado ativo: não há para onde transferir.{" "}
              {pode("ADMIN") ? <Link to="/almoxarifados">Cadastre outro almoxarifado</Link> : "Peça ao Administrador para cadastrar outro almoxarifado."}
            </span>
          </p>
        ) : (
          <>
            <div className="campo-f">
              <label htmlFor="qtd">{tipo === "INVENTARIO" ? "Quantidade contada" : "Quantidade"}</label>
              <div className={`stepper${erros.quantidade ? " invalido" : ""}`}>
                <button type="button" aria-label="Diminuir quantidade" onClick={() => ajustar(-1)} disabled={quantidade <= minimo}>
                  <Minus size={22} aria-hidden />
                </button>
                <input
                  id="qtd"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  {...propsErro("quantidade")}
                  value={Number.isFinite(quantidade) ? quantidade : ""}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "");
                    setQuantidade(v === "" ? NaN : Math.min(99999, Number(v)));
                    limparErro("quantidade");
                  }}
                  onBlur={() => !Number.isFinite(quantidade) && setQuantidade(minimo)}
                />
                <button type="button" aria-label="Aumentar quantidade" onClick={() => ajustar(1)}>
                  <Plus size={22} aria-hidden />
                </button>
              </div>
              <MsgErro c="quantidade" />
            </div>

            {tiraDoLocal && !insuficiente && Number.isFinite(quantidade) && (
              <p className="dica-saldo">
                Disponível: {disponivel}{reservado > 0 && ` (${reservado} reservado)`} · após {tipo === "SAIDA" ? "a saída" : "a transferência"}: {disponivel - quantidade}
              </p>
            )}
            {tipo === "ENTRADA" && Number.isFinite(quantidade) && (
              <p className="dica-saldo">Saldo atual: {saldoLocal} · após a entrada: {saldoLocal + quantidade}</p>
            )}
            {tipo === "INVENTARIO" && Number.isFinite(quantidade) && (
              <p className="dica-saldo">
                Saldo no sistema{variosLocais && local ? ` (${local.nome})` : ""}: {saldoLocal} · diferença: {sinal(quantidade - saldoLocal)}
              </p>
            )}
            {insuficiente && (
              <p className="aviso-saldo" role="alert">
                <TriangleAlert size={18} aria-hidden />
                <span>
                  Disponível insuficiente: há {disponivel}{" "}
                  {reservado > 0 ? `disponíve${disponivel === 1 ? "l" : "is"} (${saldoLocal} no saldo, ${reservado} reservado em pedidos aguardando aprovação)` : "no sistema"}
                  {variosLocais && local ? ` em ${local.nome}` : ""}. Se a peça está na prateleira, faça um{" "}
                  <button type="button" className="link" onClick={() => setTipo("INVENTARIO")}>inventário</button> antes.
                </span>
              </p>
            )}

            {tipo === "SAIDA" && osAtiva && (
              <p className="mov-os-ativa">
                <Wrench size={18} aria-hidden />
                <span>
                  {os === osAtiva.numero ? "Saída para a " : "OS em uso: "}<b>{osAtiva.numero}</b> · {osAtiva.titulo}
                </span>
                <button type="button" className="link" onClick={() => usarOS(null)}>Parar de usar</button>
              </p>
            )}
            {(tipo === "SAIDA" || tipo === "ENTRADA") && (
              <div className="duas">
                <div className="campo-f">
                  <label htmlFor="estacao">{tipo === "SAIDA" ? "Estação / cliente" : "Origem / fornecedor"}{tipo === "ENTRADA" && <small> (opcional)</small>}</label>
                  <CampoEstacao
                    tipo={tipo}
                    valor={estacao}
                    aoMudar={(v) => { setEstacao(v); limparErro("estacao"); }}
                    extra={propsErro("estacao")}
                  />
                  <MsgErro c="estacao" />
                </div>
                <div className="campo-f">
                  <label htmlFor="os">{tipo === "SAIDA" ? "Nº da OS / chamado" : "Nº da NF ou OS"}{tipo === "ENTRADA" && <small> (opcional)</small>}</label>
                  <input id="os" className="inp" autoComplete="off" maxLength={40} {...propsErro("os")} value={os}
                    onChange={(e) => { setOs(e.target.value); limparErro("os"); }} />
                  <MsgErro c="os" />
                </div>
              </div>
            )}
            {tipo !== "INVENTARIO" && (
              <div className="campo-f">
                <label htmlFor="motivo">Motivo</label>
                <select id="motivo" className="inp" {...propsErro("motivo")} value={motivo}
                  onChange={(e) => { setMotivo(e.target.value); limparErro("motivo"); }}>
                  <option value="" disabled>Selecione</option>
                  {MOTIVOS[tipo].map((m) => <option key={m}>{m}</option>)}
                </select>
                <MsgErro c="motivo" />
              </div>
            )}

            <div className="campo-f">
              <label htmlFor="obs">Observação <small>(opcional)</small></label>
              <textarea id="obs" className="inp" rows={2} maxLength={500} {...propsErro("observacao")} value={observacao}
                onChange={(e) => { setObservacao(e.target.value); limparErro("observacao"); }} />
              <MsgErro c="observacao" />
            </div>

            {pendente && (
              <p className="aviso-aprovacao" role="note">
                <Hourglass size={18} aria-hidden />
                <span>
                  {tipo === "INVENTARIO"
                    ? "Inventário feito por Operador vai para aprovação do Administrador. O saldo só muda quando ele aprovar."
                    : <>Este item exige aprovação. O pedido fica aguardando o Administrador e <b>reserva {Number.isFinite(quantidade) ? quantidade : ""}</b> do disponível; o saldo só muda quando ele aprovar.</>}
                </span>
              </p>
            )}
          </>
        )}

        <div className="mov-rodape">
          <div className="mini-id" aria-hidden>
            <FotoItem src={item.foto} className="mini-id-foto" />
            <div>
              <b>{item.nome}</b>
              {item.codigo}
              {tipo === "TRANSFERENCIA" && local && destino && (
                <span className="mini-id-rota">
                  {local.nome} <ArrowRight size={12} /> {ativos.find((l) => l.almoxarifadoId === destino)?.nome}
                </span>
              )}
            </div>
          </div>
          <button type="submit" className={`confirmar${pendente ? " pendente" : ""}`} disabled={enviando || insuficiente || semDestino} aria-busy={enviando}>
            {enviando ? "Registrando…" : pendente ? "Enviar para aprovação" : ACAO[tipo]}
          </button>
        </div>
      </form>
    </section>
  );
}

function sinal(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

/*
 * Estação/cliente (saída) ou origem/fornecedor (entrada) com sugestões.
 * Enquanto não há lista oficial de estações (CLAUDE.md §14), sugere o que já foi digitado antes.
 */
function CampoEstacao({
  tipo, valor, aoMudar, extra,
}: { tipo: "SAIDA" | "ENTRADA"; valor: string; aoMudar: (v: string) => void; extra: object }) {
  const [sugestoes, setSugestoes] = useState<{ valor: string; detalhe: string | null }[]>([]);
  const lista = `sugestoes-estacao-${tipo.toLowerCase()}`;

  useEffect(() => {
    let cancelado = false;
    const t = setTimeout(() => {
      const q = new URLSearchParams({ tipo });
      if (valor.trim()) q.set("busca", valor.trim());
      api<{ valor: string; detalhe: string | null }[]>(`/estacoes?${q}`)
        .then((s) => !cancelado && setSugestoes(s))
        .catch(() => {}); // sem sugestões não impede o registro
    }, 200);
    return () => {
      cancelado = true;
      clearTimeout(t);
    };
  }, [valor, tipo]);

  return (
    <>
      <input
        id="estacao"
        className="inp"
        autoComplete="off"
        maxLength={80}
        list={lista}
        placeholder={tipo === "SAIDA" ? "Digite para buscar" : "Ex.: fornecedor ou estação"}
        {...extra}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
      />
      <datalist id={lista}>
        {sugestoes.map((s) => <option key={s.valor} value={s.valor}>{s.detalhe ?? undefined}</option>)}
      </datalist>
    </>
  );
}
