import { NavLink } from "react-router";
import { ClipboardList, Package, TriangleAlert, Wrench } from "lucide-react";
import { haQuanto, ROTULO_STATUS, useOSAtiva } from "../osAtiva";
import type { OrdemServico, StatusOS } from "../tipos";

export function PilulaStatusOS({ status }: { status: StatusOS }) {
  return <span className={`pilula-os s-${status.toLowerCase()}`}>{ROTULO_STATUS[status]}</span>;
}

/** Prioridade alta aparece com ícone e texto; normal e baixa não poluem a lista. */
export function MarcaPrioridade({ prioridade, sempre = false }: { prioridade: OrdemServico["prioridade"]; sempre?: boolean }) {
  if (prioridade === "ALTA") {
    return <span className="prio-alta"><TriangleAlert size={14} aria-hidden />Alta</span>;
  }
  return sempre ? <span className="prio-outra">{prioridade === "NORMAL" ? "Normal" : "Baixa"}</span> : null;
}

/*
 * Linhas de OS: usadas no painel da barra lateral e na tela de OS do celular.
 * `mostrarStatus` quando a lista mistura status (filtro "Todas" ou busca).
 */
export function LinhasOS({
  ordens, mostrarStatus, aoEscolher,
}: { ordens: OrdemServico[]; mostrarStatus: boolean; aoEscolher?: () => void }) {
  const { osAtiva } = useOSAtiva();
  return (
    <ul className="os-linhas">
      {ordens.map((o) => {
        const emUso = osAtiva?.numero === o.numero;
        return (
          <li key={o.numero}>
            <NavLink to={`/os/${encodeURIComponent(o.numero)}`} className="os-linha" onClick={aoEscolher}>
              <span className="os-linha-topo">
                <b className="os-num">{o.numero}</b>
                <MarcaPrioridade prioridade={o.prioridade} />
                {emUso && <span className="os-em-uso"><Wrench size={13} aria-hidden />Em uso</span>}
                <span className="os-idade">{haQuanto(o.status === "CONCLUIDA" && o.concluidaEm ? o.concluidaEm : o.abertaEm)}</span>
              </span>
              <span className="os-titulo">{o.titulo}</span>
              <span className="os-meta">
                <span className="os-estacao">{o.estacao}</span>
                {o.pecas > 0 && (
                  <span className="os-pecas" title={`${o.pecas} peça(s) retirada(s)`}>
                    <Package size={13} aria-hidden />{o.pecas}<span className="so-leitor-tela"> peças retiradas</span>
                  </span>
                )}
                {mostrarStatus && <PilulaStatusOS status={o.status} />}
              </span>
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}

export function SemOS({ filtro, busca }: { filtro: StatusOS | "TODAS"; busca: string }) {
  const texto = busca
    ? `Nenhuma OS encontrada para “${busca}”.`
    : filtro === "TODAS" ? "Nenhuma OS cadastrada ainda."
    : `Nenhuma OS ${ROTULO_STATUS[filtro].toLowerCase()}.`;
  return (
    <div className="os-vazio" role="status">
      <ClipboardList size={28} aria-hidden />
      <p>{texto}</p>
    </div>
  );
}
