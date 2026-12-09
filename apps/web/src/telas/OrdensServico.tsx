import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { LinhasOS, SemOS } from "../componentes/ListaOS";
import { NovaOS } from "../componentes/NovaOS";
import type { ListaOS, StatusOS } from "../tipos";

type Filtro = StatusOS | "TODAS";
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: "ABERTA", rotulo: "Abertas" },
  { valor: "EM_ANDAMENTO", rotulo: "Em andamento" },
  { valor: "CONCLUIDA", rotulo: "Concluídas" },
  { valor: "TODAS", rotulo: "Todas" },
];

/** Tela de OS: no celular é a única entrada (Mais → Ordens de serviço); no computador, a versão larga do painel. */
export function OrdensServico() {
  const { pode } = useSessao();
  const [filtro, setFiltro] = useState<Filtro>("ABERTA");
  const [busca, setBusca] = useState("");
  const [novaOS, setNovaOS] = useState(false);

  const q = new URLSearchParams();
  if (filtro !== "TODAS") q.set("status", filtro);
  if (busca.trim()) q.set("busca", busca.trim());
  const { dados, erro, carregando } = useConsulta<ListaOS>(`/os?${q}`, 8000);

  return (
    <div className="tela-os">
      <div className="tela-os-topo">
        <h1 className="tela-titulo">Ordens de serviço</h1>
        {pode("OPERADOR") && (
          <button type="button" className="btn-ler prim" onClick={() => setNovaOS(true)}>
            <Plus size={20} aria-hidden />Nova OS
          </button>
        )}
      </div>

      <div className="chips" role="group" aria-label="Situação da OS">
        {FILTROS.map((f) => {
          const n = f.valor !== "TODAS" ? dados?.contagem[f.valor] : undefined;
          return (
            <button key={f.valor} type="button" className="chip" aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
              {f.rotulo}{n !== undefined && <span className="chip-n">{n}</span>}
            </button>
          );
        })}
      </div>

      <label className="painel-os-busca tela-os-busca">
        <Search size={18} aria-hidden />
        <span className="so-leitor-tela">Buscar OS</span>
        <input type="search" placeholder="Nº, estação ou serviço" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" />
      </label>

      <div className="tela-os-lista">
        {erro && !dados ? (
          <p className="os-erro" role="alert">{erro}</p>
        ) : carregando && !dados ? (
          <p className="os-carregando">Carregando…</p>
        ) : dados && dados.ordens.length === 0 ? (
          <SemOS filtro={filtro} busca={busca.trim()} />
        ) : dados ? (
          <LinhasOS ordens={dados.ordens} mostrarStatus={filtro === "TODAS" || !!busca.trim()} />
        ) : null}
      </div>
      {novaOS && <NovaOS aoFechar={() => setNovaOS(false)} />}
    </div>
  );
}
