import { useEffect, useRef, useState, type FormEvent } from "react";
import { Minus, Plus, TriangleAlert, Wrench } from "lucide-react";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { MOTIVOS_ENTRADA, MOTIVOS_SAIDA } from "../constantes";
import { avisarEstoqueMudou } from "../estoqueMudou";
import { useOSAtiva } from "../osAtiva";
import type { Movimentacao, Situacao } from "../tipos";
import { FotoItem } from "./FotoItem";

export type TipoMov = "SAIDA" | "ENTRADA" | "INVENTARIO";

const ROTULO_TIPO: Record<TipoMov, string> = { SAIDA: "Saída", ENTRADA: "Entrada", INVENTARIO: "Inventário" };
const ACAO: Record<TipoMov, string> = { SAIDA: "Registrar saída", ENTRADA: "Registrar entrada", INVENTARIO: "Registrar inventário" };
const FEITO: Record<TipoMov, string> = { SAIDA: "Saída registrada", ENTRADA: "Entrada registrada", INVENTARIO: "Inventário registrado" };

type Campo = "quantidade" | "estacao" | "os" | "motivo" | "observacao";
type Erros = Partial<Record<Campo, string>>;
const ORDEM_CAMPOS: Campo[] = ["quantidade", "estacao", "os", "motivo", "observacao"];
const ID_CAMPO: Record<Campo, string> = { quantidade: "qtd", estacao: "estacao", os: "os", motivo: "motivo", observacao: "obs" };

interface RespostaMovimentacao {
  movimentacao: Movimentacao;
  saldo: number;
  situacao: Situacao;
  alerta?: "critico" | "zerado";
}

interface Props {
  item: { codigo: string; nome: string; saldo: number; estoqueMinimo: number; foto: string | null };
  /** Aba aberta ao entrar (ex.: Inventário, vindo de "Registrar inventário" no cadastro). */
  tipoInicial?: TipoMov;
}

/*
 * Formulário de Saída / Entrada / Inventário da ficha (CLAUDE.md §8).
 * O back-end valida tudo de novo (RN01–RN10); aqui a validação só poupa uma ida ao servidor.
 * No celular, o rodapé com miniatura + nome + código + botão fica fixo no lugar da barra de navegação.
 */
export function FormMovimentacao({ item, tipoInicial = "SAIDA" }: Props) {
  const avisar = useAvisar();
  const { osAtiva, usarOS } = useOSAtiva();
  const [tipo, setTipo] = useState<TipoMov>(tipoInicial);
  const [quantidade, setQuantidade] = useState(1);
  const [estacao, setEstacao] = useState("");
  const [os, setOs] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");
  const [erros, setErros] = useState<Erros>({});
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);

  // Inventário começa com o saldo atual; saída/entrada começam em 1.
  // Saída com uma OS em uso: estação, OS e motivo vêm da OS (o técnico ainda pode mudar).
  useEffect(() => {
    setQuantidade(tipo === "INVENTARIO" ? item.saldo : 1);
    if (tipo === "SAIDA" && osAtiva) {
      setEstacao(osAtiva.estacao);
      setOs(osAtiva.numero);
      setMotivo((MOTIVOS_SAIDA as readonly string[]).includes(osAtiva.motivo) ? osAtiva.motivo : "");
    } else {
      setMotivo("");
    }
    setErros({});
  }, [tipo, osAtiva?.numero]); // eslint-disable-line react-hooks/exhaustive-deps

  const minimo = tipo === "INVENTARIO" ? 0 : 1; // RN10
  const insuficiente = tipo === "SAIDA" && quantidade > item.saldo; // RN01 (o back-end valida de novo)
  const motivos = tipo === "SAIDA" ? MOTIVOS_SAIDA : MOTIVOS_ENTRADA;

  function ajustar(n: number) {
    setQuantidade((q) => Math.max(minimo, (Number.isFinite(q) ? q : minimo) + n));
    limparErro("quantidade");
  }

  function limparErro(campo: Campo) {
    setErros((e) => (e[campo] ? { ...e, [campo]: undefined } : e));
  }

  function validar(): Erros {
    const e: Erros = {};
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
    if (enviandoRef.current || insuficiente) return;
    const e = validar();
    if (Object.keys(e).length) return mostrarErros(e);

    enviandoRef.current = true;
    setEnviando(true);
    try {
      const r = await api<RespostaMovimentacao>("/movimentacoes", {
        method: "POST",
        body: JSON.stringify({
          item: item.codigo,
          tipo,
          quantidade,
          ...(tipo !== "INVENTARIO" ? { estacao, os, motivo } : {}),
          observacao,
        }),
      });
      avisarSucesso(r);
      setQuantidade(tipo === "INVENTARIO" ? r.saldo : 1);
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

  function avisarSucesso(r: RespostaMovimentacao) {
    const m = r.movimentacao;
    const texto =
      tipo === "INVENTARIO"
        ? `${item.nome} (${item.codigo}) · contagem ${m.quantidade}, diferença ${sinal(m.saldoPosterior - m.saldoAnterior)} · saldo agora ${r.saldo}`
        : `${m.quantidade} × ${item.nome} (${item.codigo}) · saldo agora ${r.saldo}`;
    avisar({ tipo: "sucesso", titulo: FEITO[tipo], texto });
    if (r.alerta === "critico") {
      avisar({ tipo: "critico", titulo: "Estoque crítico", texto: `${item.nome} está com ${r.saldo} (mínimo ${item.estoqueMinimo}). Providencie reposição.` });
    } else if (r.alerta === "zerado") {
      avisar({ tipo: "zerado", titulo: "Estoque zerado", texto: `${item.nome} ficou sem saldo. Providencie reposição.` });
    }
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
        // Saldo mudou em outro aparelho: atualiza a ficha; o aviso de saldo insuficiente aparece com o valor novo.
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

  return (
    <section className="mov" aria-label="Registrar movimentação">
      <div className="segmento" role="group" aria-label="Tipo de movimentação">
        {(Object.keys(ROTULO_TIPO) as TipoMov[]).map((t) => (
          <button key={t} type="button" className={t === "SAIDA" ? "saida" : undefined} aria-pressed={tipo === t} onClick={() => setTipo(t)}>
            {ROTULO_TIPO[t]}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} noValidate>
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

        {tipo === "SAIDA" && !insuficiente && Number.isFinite(quantidade) && (
          <p className="dica-saldo">Disponível: {item.saldo} · após a saída: {item.saldo - quantidade}</p>
        )}
        {tipo === "ENTRADA" && Number.isFinite(quantidade) && (
          <p className="dica-saldo">Saldo atual: {item.saldo} · após a entrada: {item.saldo + quantidade}</p>
        )}
        {tipo === "INVENTARIO" && Number.isFinite(quantidade) && (
          <p className="dica-saldo">
            Saldo no sistema: {item.saldo} · diferença: {sinal(quantidade - item.saldo)}
          </p>
        )}
        {insuficiente && (
          <p className="aviso-saldo" role="alert">
            <TriangleAlert size={18} aria-hidden />
            <span>
              Saldo insuficiente: há {item.saldo} no sistema. Se a peça está na prateleira, faça um{" "}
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
        {tipo !== "INVENTARIO" && (
          <>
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
            <div className="campo-f">
              <label htmlFor="motivo">Motivo</label>
              <select id="motivo" className="inp" {...propsErro("motivo")} value={motivo}
                onChange={(e) => { setMotivo(e.target.value); limparErro("motivo"); }}>
                <option value="" disabled>Selecione</option>
                {motivos.map((m) => <option key={m}>{m}</option>)}
              </select>
              <MsgErro c="motivo" />
            </div>
          </>
        )}

        <div className="campo-f">
          <label htmlFor="obs">Observação <small>(opcional)</small></label>
          <textarea id="obs" className="inp" rows={2} maxLength={500} {...propsErro("observacao")} value={observacao}
            onChange={(e) => { setObservacao(e.target.value); limparErro("observacao"); }} />
          <MsgErro c="observacao" />
        </div>

        <div className="mov-rodape">
          <div className="mini-id" aria-hidden>
            <FotoItem src={item.foto} className="mini-id-foto" />
            <div>
              <b>{item.nome}</b>
              {item.codigo}
            </div>
          </div>
          <button type="submit" className="confirmar" disabled={enviando || insuficiente} aria-busy={enviando}>
            {enviando ? "Registrando…" : ACAO[tipo]}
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
