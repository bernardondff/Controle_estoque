import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { api, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import { MOTIVOS_SAIDA } from "../constantes";
import { avisarEstoqueMudou } from "../estoqueMudou";
import type { OrdemServico, PrioridadeOS } from "../tipos";
import { Modal } from "./Modal";

type Campo = "numero" | "titulo" | "estacao" | "motivo" | "prioridade" | "descricao";
const ORDEM: Campo[] = ["numero", "titulo", "estacao", "motivo", "descricao"];

/** Abrir OS (Operador). Depois de criada, abre a ficha da OS. */
export function NovaOS({ aoFechar }: { aoFechar: () => void }) {
  const avisar = useAvisar();
  const navegar = useNavigate();
  const [v, setV] = useState({ numero: "", titulo: "", estacao: "", motivo: "", descricao: "" });
  const [prioridade, setPrioridade] = useState<PrioridadeOS>("NORMAL");
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({});
  const [geral, setGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);

  const mudar = (c: keyof typeof v, valor: string) => {
    setV((x) => ({ ...x, [c]: valor }));
    setErros((e) => ({ ...e, [c]: undefined }));
  };

  function mostrar(e: Partial<Record<Campo, string>>) {
    setErros(e);
    const primeiro = ORDEM.find((c) => e[c]);
    if (primeiro) document.getElementById(`nos-${primeiro}`)?.focus();
  }

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (enviandoRef.current) return;
    const e: Partial<Record<Campo, string>> = {};
    if (!v.numero.trim()) e.numero = "Informe o nº da OS.";
    if (!v.titulo.trim()) e.titulo = "Descreva o serviço em poucas palavras.";
    if (!v.estacao.trim()) e.estacao = "Informe a estação ou o cliente.";
    if (!v.motivo) e.motivo = "Escolha o tipo de serviço.";
    if (Object.keys(e).length) return mostrar(e);

    enviandoRef.current = true;
    setEnviando(true);
    setGeral(null);
    try {
      const os = await api<OrdemServico>("/os", { method: "POST", body: JSON.stringify({ ...v, prioridade }) });
      avisar({ tipo: "sucesso", titulo: "OS aberta", texto: `${os.numero} · ${os.titulo}` });
      avisarEstoqueMudou(); // atualiza a barra de OS
      aoFechar();
      navegar(`/os/${encodeURIComponent(os.numero)}`);
    } catch (err) {
      const campos = err instanceof ErroApi ? (err.dados as { campos?: Record<string, string> } | undefined)?.campos : undefined;
      if (campos && Object.keys(campos).some((c) => ORDEM.includes(c as Campo))) mostrar(campos as Partial<Record<Campo, string>>);
      else setGeral(err instanceof Error ? err.message : "Não foi possível abrir a OS.");
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  const erro = (c: Campo) => (erros[c] ? <p className="erro-campo" id={`erro-nos-${c}`}>{erros[c]}</p> : null);
  const aria = (c: Campo) => (erros[c] ? { "aria-invalid": true as const, "aria-describedby": `erro-nos-${c}` } : {});

  return (
    <Modal titulo="Nova ordem de serviço" aoFechar={aoFechar}>
      <form onSubmit={enviar} noValidate className="modal-form">
        {geral && <p className="acesso-erro" role="alert">{geral}</p>}
        <div className="duas">
          <div className="campo-f">
            <label htmlFor="nos-numero">Nº da OS / chamado</label>
            <input id="nos-numero" className="inp" autoComplete="off" autoCapitalize="characters" maxLength={40}
              placeholder="OS-2026-0000" value={v.numero} {...aria("numero")} onChange={(e) => mudar("numero", e.target.value)} autoFocus />
            {erro("numero")}
          </div>
          <div className="campo-f">
            <label htmlFor="nos-estacao">Estação / cliente</label>
            <input id="nos-estacao" className="inp" autoComplete="off" maxLength={80} value={v.estacao} {...aria("estacao")}
              onChange={(e) => mudar("estacao", e.target.value)} />
            {erro("estacao")}
          </div>
        </div>
        <div className="campo-f">
          <label htmlFor="nos-titulo">Serviço</label>
          <input id="nos-titulo" className="inp" autoComplete="off" maxLength={120} placeholder="Ex.: rádio sem comunicação"
            value={v.titulo} {...aria("titulo")} onChange={(e) => mudar("titulo", e.target.value)} />
          {erro("titulo")}
        </div>
        <div className="duas">
          <div className="campo-f">
            <label htmlFor="nos-motivo">Tipo de serviço</label>
            <select id="nos-motivo" className="inp" value={v.motivo} {...aria("motivo")} onChange={(e) => mudar("motivo", e.target.value)}>
              <option value="" disabled>Selecione</option>
              {MOTIVOS_SAIDA.map((m) => <option key={m}>{m}</option>)}
            </select>
            {erro("motivo")}
          </div>
          <fieldset className="campo-f os-prio-escolha">
            <legend>Prioridade</legend>
            <div className="segmento" role="group" aria-label="Prioridade">
              {(["ALTA", "NORMAL", "BAIXA"] as PrioridadeOS[]).map((p) => (
                <button key={p} type="button" aria-pressed={prioridade === p} onClick={() => setPrioridade(p)}>
                  {p === "ALTA" ? "Alta" : p === "NORMAL" ? "Normal" : "Baixa"}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="campo-f">
          <label htmlFor="nos-descricao">Detalhes <small>(opcional)</small></label>
          <textarea id="nos-descricao" className="inp" rows={2} maxLength={1000} value={v.descricao} {...aria("descricao")}
            onChange={(e) => mudar("descricao", e.target.value)} />
          {erro("descricao")}
        </div>
        <div className="modal-botoes">
          <button type="button" className="btn-ler sec" onClick={aoFechar}>Cancelar</button>
          <button type="submit" className="btn-ler prim" disabled={enviando} aria-busy={enviando}>{enviando ? "Abrindo…" : "Abrir OS"}</button>
        </div>
      </form>
    </Modal>
  );
}
