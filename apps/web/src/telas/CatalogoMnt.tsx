import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Database, PackageSearch, RefreshCw, Search, X } from "lucide-react";
import { useConsulta } from "../hooks/useConsulta";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import type { ItemComSaldo } from "../tipos";

/*
 * Catálogo MNT (CLAUDE.md §2): itens controlados no Oracle. Aqui só para identificar a peça
 * pela foto, pelo código ALM ou pela etiqueta MNT — sem saldo e sem movimentação (RN03).
 */
export function CatalogoMnt() {
  const [params, setParams] = useSearchParams();
  const busca = params.get("busca") ?? "";
  const consulta = new URLSearchParams({ categoria: "MNT" });
  if (busca) consulta.set("busca", busca);
  const { dados, erro, carregando, recarregar } = useConsulta<ItemComSaldo[]>(`/itens?${consulta}`, 15000);

  function buscar(texto: string) {
    const p = new URLSearchParams(params);
    if (texto) p.set("busca", texto);
    else p.delete("busca");
    setParams(p, { replace: true });
  }

  return (
    <>
      <div className="mnt-topo">
        <h1 className="tela-titulo">Catálogo MNT</h1>
        <CampoBusca valor={busca} aoMudar={buscar} />
      </div>
      <p className="mnt-oracle">
        <Database size={20} aria-hidden />
        <span>
          Estes itens são controlados no <b>Oracle</b>. Aqui servem só para identificar a peça pela foto, pelo código
          ALM ou pela etiqueta MNT: não têm saldo nem movimentação.
        </span>
      </p>

      {carregando && !dados ? (
        <p className="hist-carregando" role="status">Carregando catálogo…</p>
      ) : erro && !dados ? (
        <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar o catálogo">
          {erro}{" "}
          <button type="button" className="link" onClick={() => void recarregar()}>Tentar de novo</button>
        </EstadoVazio>
      ) : !dados || dados.length === 0 ? (
        busca ? (
          <EstadoVazio icone={PackageSearch} titulo="Nenhum item MNT encontrado">
            Confira a grafia ou busque pelo código ALM ou pela etiqueta.{" "}
            <button type="button" className="link" onClick={() => buscar("")}>Limpar busca</button>
          </EstadoVazio>
        ) : (
          <EstadoVazio icone={Database} titulo="Nenhum item MNT cadastrado">
            Itens controlados no Oracle aparecem aqui depois de cadastrados como MNT.
          </EstadoVazio>
        )
      ) : (
        <ul className="grade mnt-grade">
          {dados.map((i) => (
            <li key={i.codigo}>
              <Link to={`/itens/${i.codigo}`} className="card mnt-card" aria-label={`${i.nome}, ${i.codigo}, item MNT controlado no Oracle`}>
                <FotoItem src={i.foto} className="card-foto" />
                <div className="mnt-corpo">
                  <h2 className="card-nome">{i.nome}</h2>
                  <span className="cod">{i.codigo}</span>
                  <span className="mnt-etiqueta">
                    Etiqueta MNT: {i.etiquetaMnt ? <b>{i.etiquetaMnt}</b> : <span className="pendente">não cadastrada</span>}
                  </span>
                  <span className="pilula p-mnt">MNT · Oracle</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CampoBusca({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  useEffect(() => {
    if (texto.trim() === valor) return;
    const t = setTimeout(() => aoMudar(texto.trim()), 300);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <label className="campo-busca">
      <Search size={20} aria-hidden />
      <input
        type="search"
        placeholder="Buscar por nome, código ou etiqueta"
        aria-label="Buscar no catálogo MNT por nome, código ou etiqueta"
        autoComplete="off"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {texto && (
        <button type="button" aria-label="Limpar busca" onClick={() => { setTexto(""); aoMudar(""); }}>
          <X size={18} aria-hidden />
        </button>
      )}
    </label>
  );
}
