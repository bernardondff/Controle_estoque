import { ArrowDownLeft, ArrowUpRight, ClipboardCheck, Undo2, type LucideIcon } from "lucide-react";
import type { Movimentacao, TipoMovimentacao } from "../tipos";
import { formatarDataCurta, formatarDataHora } from "../util/formato";

export const TIPO: Record<TipoMovimentacao, { rotulo: string; icone: LucideIcon; classe: string }> = {
  SAIDA: { rotulo: "Saída", icone: ArrowUpRight, classe: "t-saida" },
  ENTRADA: { rotulo: "Entrada", icone: ArrowDownLeft, classe: "t-entrada" },
  INVENTARIO: { rotulo: "Inventário", icone: ClipboardCheck, classe: "t-inventario" },
  ESTORNO: { rotulo: "Estorno", icone: Undo2, classe: "t-estorno" },
};

/** Variação no saldo, com sinal: −1, +2, ±0. */
export function variacao(m: Movimentacao) {
  const d = m.saldoPosterior - m.saldoAnterior;
  return { texto: d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "±0", classe: d > 0 ? "v-mais" : d < 0 ? "v-menos" : "" };
}

export function Tipo({ m }: { m: Movimentacao }) {
  const t = TIPO[m.tipo];
  const Icone = t.icone;
  return (
    <span className={`tipo ${t.classe}`}>
      <Icone size={18} aria-hidden />
      {t.rotulo}
    </span>
  );
}

export function HistoricoItem({ movimentacoes }: { movimentacoes: Movimentacao[] }) {
  return (
    <>
      <div className="tabela-moldura hist-tabela">
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Tipo</th>
              <th scope="col" className="num">Variação</th>
              <th scope="col" className="num">Saldo</th>
              <th scope="col">Estação / origem</th>
              <th scope="col">OS / NF</th>
              <th scope="col">Motivo</th>
              <th scope="col">Usuário</th>
            </tr>
          </thead>
          <tbody>
            {movimentacoes.map((m) => {
              const v = variacao(m);
              return (
                <tr key={m.id} className={m.estornada ? "estornada" : undefined}>
                  <td className="nowrap">{formatarDataHora(m.dataHora)}</td>
                  <td><Tipo m={m} />{m.estornada && <span className="marca-estornada">estornada</span>}</td>
                  <td className={`num ${v.classe}`}>{v.texto}</td>
                  <td className="num">{m.saldoPosterior}</td>
                  <td>{m.estacao ?? <span className="suave">—</span>}</td>
                  <td>{m.os ?? <span className="suave">—</span>}</td>
                  <td>{m.motivo}</td>
                  <td className="suave">{m.usuario.nome}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="hist-lista">
        {movimentacoes.map((m) => {
          const v = variacao(m);
          const detalhes = [m.estacao, m.os, m.usuario.nome].filter(Boolean).join(" · ");
          return (
            <li key={m.id} className={m.estornada ? "estornada" : undefined}>
              <span className="hist-linha1">
                <Tipo m={m} /> <b className={v.classe}>{v.texto}</b>
                {m.estornada && <span className="marca-estornada">estornada</span>}
              </span>
              <time className="suave" dateTime={m.dataHora}>{formatarDataCurta(m.dataHora)}</time>
              <span className="hist-det">{detalhes || m.motivo}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
