import { useEffect, useState, type FormEvent } from "react";
import { Minus, Plus, TriangleAlert } from "lucide-react";
import { MOTIVOS_ENTRADA, MOTIVOS_SAIDA } from "../constantes";
import { FotoItem } from "./FotoItem";

export type TipoMov = "SAIDA" | "ENTRADA" | "INVENTARIO";

const ROTULO_TIPO: Record<TipoMov, string> = { SAIDA: "Saída", ENTRADA: "Entrada", INVENTARIO: "Inventário" };
const ACAO: Record<TipoMov, string> = { SAIDA: "Registrar saída", ENTRADA: "Registrar entrada", INVENTARIO: "Registrar inventário" };

interface Props {
  item: { codigo: string; nome: string; saldo: number; foto: string | null };
}

/*
 * Formulário de Saída / Entrada / Inventário da ficha (CLAUDE.md §8).
 * Etapa 3: layout e regras de tela. A gravação (POST /api/movimentacoes) entra na etapa 5.
 * No celular, o rodapé com miniatura + nome + código + botão fica fixo no lugar da barra de navegação.
 */
export function FormMovimentacao({ item }: Props) {
  const [tipo, setTipo] = useState<TipoMov>("SAIDA");
  const [quantidade, setQuantidade] = useState(1);
  const [estacao, setEstacao] = useState("");
  const [os, setOs] = useState("");
  const [motivo, setMotivo] = useState("");
  const [observacao, setObservacao] = useState("");

  // Inventário começa com o saldo atual; saída/entrada começam em 1.
  useEffect(() => {
    setQuantidade(tipo === "INVENTARIO" ? item.saldo : 1);
    setMotivo("");
  }, [tipo]); // eslint-disable-line react-hooks/exhaustive-deps

  const minimo = tipo === "INVENTARIO" ? 0 : 1; // RN10
  const insuficiente = tipo === "SAIDA" && quantidade > item.saldo; // RN01 (o back-end valida de novo)
  const motivos = tipo === "SAIDA" ? MOTIVOS_SAIDA : MOTIVOS_ENTRADA;

  function ajustar(n: number) {
    setQuantidade((q) => Math.max(minimo, (Number.isFinite(q) ? q : minimo) + n));
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
  }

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
          <div className="stepper">
            <button type="button" aria-label="Diminuir quantidade" onClick={() => ajustar(-1)} disabled={quantidade <= minimo}>
              <Minus size={22} aria-hidden />
            </button>
            <input
              id="qtd"
              inputMode="numeric"
              pattern="[0-9]*"
              value={Number.isFinite(quantidade) ? quantidade : ""}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                setQuantidade(v === "" ? NaN : Math.min(99999, Number(v)));
              }}
              onBlur={() => !Number.isFinite(quantidade) && setQuantidade(minimo)}
            />
            <button type="button" aria-label="Aumentar quantidade" onClick={() => ajustar(1)}>
              <Plus size={22} aria-hidden />
            </button>
          </div>
        </div>

        {tipo === "SAIDA" && !insuficiente && Number.isFinite(quantidade) && (
          <p className="dica-saldo">Disponível: {item.saldo} · após a saída: {item.saldo - quantidade}</p>
        )}
        {tipo === "ENTRADA" && Number.isFinite(quantidade) && (
          <p className="dica-saldo">Saldo atual: {item.saldo} · após a entrada: {item.saldo + quantidade}</p>
        )}
        {tipo === "INVENTARIO" && Number.isFinite(quantidade) && (
          <p className="dica-saldo">
            Saldo no sistema: {item.saldo} · diferença: {quantidade - item.saldo > 0 ? "+" : ""}{quantidade - item.saldo}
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

        {tipo !== "INVENTARIO" && (
          <>
            <div className="duas">
              <div className="campo-f">
                <label htmlFor="estacao">{tipo === "SAIDA" ? "Estação / cliente" : "Origem / fornecedor"}</label>
                <input id="estacao" className="inp" autoComplete="off" value={estacao} onChange={(e) => setEstacao(e.target.value)}
                  placeholder={tipo === "SAIDA" ? "Digite para buscar" : "Ex.: fornecedor ou estação"} />
              </div>
              <div className="campo-f">
                <label htmlFor="os">{tipo === "SAIDA" ? "Nº da OS / chamado" : "Nº da NF ou OS"}</label>
                <input id="os" className="inp" autoComplete="off" value={os} onChange={(e) => setOs(e.target.value)} />
              </div>
            </div>
            <div className="campo-f">
              <label htmlFor="motivo">Motivo</label>
              <select id="motivo" className="inp" value={motivo} onChange={(e) => setMotivo(e.target.value)}>
                <option value="" disabled>Selecione</option>
                {motivos.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
          </>
        )}

        <div className="campo-f">
          <label htmlFor="obs">Observação <small>(opcional)</small></label>
          <textarea id="obs" className="inp" rows={2} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
        </div>

        <p className="nota-etapa">A gravação de movimentações chega na etapa 5.</p>

        <div className="mov-rodape">
          <div className="mini-id" aria-hidden>
            <FotoItem src={item.foto} className="mini-id-foto" />
            <div>
              <b>{item.nome}</b>
              {item.codigo}
            </div>
          </div>
          <button type="submit" className="confirmar" disabled>
            {ACAO[tipo]}
          </button>
        </div>
      </form>
    </section>
  );
}
