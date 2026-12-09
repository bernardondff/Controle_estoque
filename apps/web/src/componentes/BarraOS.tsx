import { useEffect, useRef, useState, type ComponentType } from "react";
import { NavLink } from "react-router";
import {
  ClipboardCheck, ClipboardClock, ClipboardList, History, PanelLeftClose, PanelLeftOpen, Plus, Search, Wrench, X,
  type LucideProps,
} from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { useOSAtiva } from "../osAtiva";
import type { ListaOS, StatusOS } from "../tipos";
import { LinhasOS, SemOS } from "./ListaOS";
import { NovaOS } from "./NovaOS";

type Filtro = StatusOS | "TODAS";

const FILTROS: { valor: StatusOS; rotulo: string; icone: ComponentType<LucideProps> }[] = [
  { valor: "ABERTA", rotulo: "Abertas", icone: ClipboardList },
  { valor: "EM_ANDAMENTO", rotulo: "Em andamento", icone: ClipboardClock },
  { valor: "CONCLUIDA", rotulo: "Concluídas", icone: ClipboardCheck },
];

const CHAVE_ABERTO = "almox:barra-os-aberta";
const lerAberto = () => {
  try {
    return localStorage.getItem(CHAVE_ABERTO) === "1";
  } catch {
    return false;
  }
};
/** No tablet o painel fica por cima do conteúdo: fecha ao escolher uma OS. */
const painelSobreposto = () => window.matchMedia("(max-width: 1023px)").matches;

/*
 * Barra lateral de ordens de serviço (tablet e computador).
 * Trilho estreito de ícones sempre visível; o painel com a lista abre ao lado.
 * No celular ela some: as OS ficam em Mais → Ordens de serviço (/os).
 */
export function BarraOS() {
  const { pode } = useSessao();
  const { osAtiva } = useOSAtiva();
  const [aberto, setAberto] = useState(lerAberto);
  const [filtro, setFiltro] = useState<Filtro>("ABERTA");
  const [busca, setBusca] = useState("");
  const [novaOS, setNovaOS] = useState(false);
  const campoBusca = useRef<HTMLInputElement>(null);

  const q = new URLSearchParams();
  if (filtro !== "TODAS") q.set("status", filtro);
  if (busca.trim()) q.set("busca", busca.trim());
  const { dados, erro, carregando } = useConsulta<ListaOS>(`/os?${q}`, 8000);

  useEffect(() => {
    try {
      localStorage.setItem(CHAVE_ABERTO, aberto ? "1" : "0");
    } catch {
      /* preferência só nesta visita */
    }
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && painelSobreposto() && setAberto(false);
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [aberto]);

  /** Ícone de filtro: abre o painel nele; clicar de novo no filtro ativo fecha. */
  function escolher(f: Filtro) {
    if (aberto && filtro === f && !busca) return setAberto(false);
    setFiltro(f);
    setBusca("");
    setAberto(true);
  }

  function buscar() {
    setFiltro("TODAS");
    setAberto(true);
    requestAnimationFrame(() => campoBusca.current?.focus());
  }

  const contagem = dados?.contagem;
  const rotuloFiltro = filtro === "TODAS" ? "Todas as OS" : FILTROS.find((f) => f.valor === filtro)!.rotulo;

  return (
    <aside className={`barra-os${aberto ? " aberta" : ""}`} aria-label="Ordens de serviço">
      <nav className="trilho" aria-label="Filtros de OS">
        <BotaoTrilho
          rotulo={aberto ? "Recolher lista de OS" : "Mostrar lista de OS"}
          icone={aberto ? PanelLeftClose : PanelLeftOpen}
          aoClicar={() => setAberto((a) => !a)}
          expandido={aberto}
        />
        <hr />
        {pode("OPERADOR") && <BotaoTrilho rotulo="Nova OS" icone={Plus} aoClicar={() => setNovaOS(true)} />}
        {FILTROS.map((f) => (
          <BotaoTrilho
            key={f.valor}
            rotulo={f.rotulo}
            icone={f.icone}
            ativo={aberto && filtro === f.valor}
            aoClicar={() => escolher(f.valor)}
            contador={f.valor === "CONCLUIDA" ? undefined : contagem?.[f.valor]}
          />
        ))}
        {osAtiva && (
          <NavLink to={`/os/${encodeURIComponent(osAtiva.numero)}`} className="trilho-bt em-uso" aria-label={`OS em uso: ${osAtiva.numero}`} title={`OS em uso: ${osAtiva.numero}`}>
            <Wrench size={20} aria-hidden />
          </NavLink>
        )}
        <BotaoTrilho rotulo="Todas as OS" icone={History} ativo={aberto && filtro === "TODAS"} aoClicar={() => escolher("TODAS")} />
        <div className="trilho-fim">
          <BotaoTrilho rotulo="Buscar OS" icone={Search} aoClicar={buscar} />
        </div>
      </nav>

      {aberto && (
        <section className="painel-os" aria-label={rotuloFiltro}>
          <div className="painel-os-topo">
            <h2>{busca ? "Busca" : rotuloFiltro}</h2>
            <span className="painel-os-conta" aria-live="polite">{dados ? dados.ordens.length : ""}</span>
            <button type="button" className="painel-os-fechar" aria-label="Fechar lista de OS" onClick={() => setAberto(false)}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <label className="painel-os-busca">
            <Search size={18} aria-hidden />
            <span className="so-leitor-tela">Buscar OS</span>
            <input
              ref={campoBusca}
              type="search"
              placeholder="Nº, estação ou serviço"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="painel-os-lista">
            {erro && !dados ? (
              <p className="os-erro" role="alert">{erro}</p>
            ) : carregando && !dados ? (
              <p className="os-carregando">Carregando…</p>
            ) : dados && dados.ordens.length === 0 ? (
              <SemOS filtro={filtro} busca={busca.trim()} />
            ) : dados ? (
              <LinhasOS
                ordens={dados.ordens}
                mostrarStatus={filtro === "TODAS" || !!busca.trim()}
                aoEscolher={() => painelSobreposto() && setAberto(false)}
              />
            ) : null}
          </div>
          <NavLink to="/os" className="painel-os-rodape" onClick={() => painelSobreposto() && setAberto(false)}>
            Abrir tela de ordens de serviço
          </NavLink>
        </section>
      )}
      {aberto && <div className="barra-os-veu" aria-hidden onClick={() => setAberto(false)} />}
      {novaOS && <NovaOS aoFechar={() => setNovaOS(false)} />}
    </aside>
  );
}

function BotaoTrilho({
  rotulo, icone: Icone, aoClicar, ativo, expandido, contador,
}: {
  rotulo: string;
  icone: ComponentType<LucideProps>;
  aoClicar: () => void;
  ativo?: boolean;
  expandido?: boolean;
  contador?: number;
}) {
  return (
    <button
      type="button"
      className={`trilho-bt${ativo ? " ativo" : ""}`}
      aria-label={contador ? `${rotulo} (${contador})` : rotulo}
      aria-pressed={ativo}
      aria-expanded={expandido}
      title={rotulo}
      onClick={aoClicar}
    >
      <Icone size={20} aria-hidden />
      {!!contador && <span className="trilho-conta" aria-hidden>{contador > 99 ? "99+" : contador}</span>}
    </button>
  );
}
