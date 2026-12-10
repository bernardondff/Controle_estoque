import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ClipboardCheck, Undo2, type LucideIcon } from "lucide-react";
import type { Movimentacao, TipoMovimentacao } from "../tipos";
import { formatarDataCurta, formatarDataHora } from "../util/formato";

export const TIPO: Record<TipoMovimentacao, { rotulo: string; icone: LucideIcon; classe: string }> = {
  SAIDA: { rotulo: "Saída", icone: ArrowUpRight, classe: "t-saida" },
  ENTRADA: { rotulo: "Entrada", icone: ArrowDownLeft, classe: "t-entrada" },
  TRANSFERENCIA: { rotulo: "Transferência", icone: ArrowLeftRight, classe: "t-transferencia" },
  INVENTARIO: { rotulo: "Inventário", icone: ClipboardCheck, classe: "t-inventario" },
  ESTORNO: { rotulo: "Estorno", icone: Undo2, classe: "t-estorno" },
};

/** O lançamento alterou o saldo? Pedido aguardando ou rejeitado não (RN13). */
export const valeu = (m: Movimentacao) => m.situacao === null || m.situacao === "aprovada";

/** Transferência (ou o estorno dela) não muda o total: só move entre almoxarifados. */
export const ehTransferencia = (m: Movimentacao) => m.tipo === "TRANSFERENCIA" || (m.tipo === "ESTORNO" && !!m.almoxarifadoDestino);

/** Variação no saldo do almoxarifado, com sinal: −1, +2, ±0; "—" quando não alterou. */
export function variacao(m: Movimentacao) {
  if (!valeu(m)) return { texto: "—", classe: "suave" };
  const d = m.saldoPosterior - m.saldoAnterior;
  return { texto: d > 0 ? `+${d}` : d < 0 ? `−${-d}` : "±0", classe: d > 0 ? "v-mais" : d < 0 ? "v-menos" : "" };
}

/** "Central" ou "Central → Veículo Norte" (na transferência, origem → destino; no estorno dela, o caminho de volta). */
export function rotaAlmox(m: Movimentacao): string {
  if (!m.almoxarifadoDestino) return m.almoxarifado.nome;
  return m.tipo === "ESTORNO"
    ? `${m.almoxarifadoDestino.nome} → ${m.almoxarifado.nome}`
    : `${m.almoxarifado.nome} → ${m.almoxarifadoDestino.nome}`;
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

const ROTULO_PEDIDO = { pendente: "Aguardando", aprovada: "Aprovada", rejeitada: "Rejeitada" } as const;

/** Situação do pedido (só nos que passaram por aprovação). Rejeitada mostra o motivo. */
export function MarcaPedido({ m, comMotivo }: { m: Movimentacao; comMotivo?: boolean }) {
  if (!m.situacao) return null;
  return (
    <span className={`marca-pedido mp-${m.situacao}`} title={m.aprovacao?.motivoRejeicao ?? undefined}>
      {ROTULO_PEDIDO[m.situacao]}
      {comMotivo && m.aprovacao?.motivoRejeicao && <span className="mp-motivo">: {m.aprovacao.motivoRejeicao}</span>}
    </span>
  );
}

export function HistoricoItem({ movimentacoes }: { movimentacoes: Movimentacao[] }) {
  const variosLocais = new Set(movimentacoes.flatMap((m) => [m.almoxarifado.id, m.almoxarifadoDestino?.id].filter(Boolean))).size > 1;
  return (
    <>
      <div className="tabela-moldura hist-tabela">
        <table className="tabela">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Tipo</th>
              {variosLocais && <th scope="col">Almoxarifado</th>}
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
                <tr key={m.id} className={m.estornada || m.situacao === "rejeitada" ? "estornada" : undefined}>
                  <td className="nowrap">{formatarDataHora(m.dataHora)}</td>
                  <td>
                    <Tipo m={m} />
                    {m.estornada && <span className="marca-estornada">estornada</span>}
                    <MarcaPedido m={m} />
                  </td>
                  {variosLocais && <td className="suave">{rotaAlmox(m)}</td>}
                  <td className={`num ${v.classe}`}>{v.texto}</td>
                  <td className="num">{valeu(m) ? m.saldoPosterior : <span className="suave">—</span>}</td>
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
          const detalhes = [variosLocais || ehTransferencia(m) ? rotaAlmox(m) : null, m.estacao, m.os, m.usuario.nome].filter(Boolean).join(" · ");
          return (
            <li key={m.id} className={m.estornada || m.situacao === "rejeitada" ? "estornada" : undefined}>
              <span className="hist-linha1">
                <Tipo m={m} /> <b className={v.classe}>{ehTransferencia(m) && valeu(m) ? `${m.quantidade} un.` : v.texto}</b>
                {m.estornada && <span className="marca-estornada">estornada</span>}
                <MarcaPedido m={m} />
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
