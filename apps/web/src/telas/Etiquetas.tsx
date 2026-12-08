import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ChevronLeft, Lock, Minus, Plus, Printer, QrCode, RefreshCw, Search } from "lucide-react";
import { useAvisar } from "../avisos";
import { useOcultarBarraInferior } from "../barraInferior";
import { useConsulta } from "../hooks/useConsulta";
import { useSessao } from "../sessao";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { FotoItem } from "../componentes/FotoItem";
import type { ItemCadastro } from "../tipos";

/*
 * Impressão de etiquetas (Administrador — etapa 8). Folha A4 com 2 × 7 etiquetas de 99 × 38 mm.
 * Escolhe os itens e quantas cópias de cada; numa folha já usada, toca na primeira etiqueta livre.
 * Rota: /cadastro/etiquetas?itens=ALM000023,ALM000031 (os itens chegam marcados).
 */

const POR_FOLHA = 14;
const COPIAS_MAXIMO = 99;
const normalizar = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function Etiquetas() {
  const { pode } = useSessao();
  if (!pode("ADMIN")) {
    return (
      <>
        <h1 className="tela-titulo">Imprimir etiquetas</h1>
        <EstadoVazio icone={Lock} titulo="Só para Administrador">
          Peça ao responsável pelo almoxarifado para imprimir as etiquetas.
        </EstadoVazio>
      </>
    );
  }
  return <EtiquetasAdmin />;
}

function EtiquetasAdmin() {
  const avisar = useAvisar();
  const [params] = useSearchParams();
  const lista = useConsulta<ItemCadastro[]>("/cadastro/itens", 0);
  const [selecao, setSelecao] = useState<Map<string, number>>(() => new Map(
    (params.get("itens") ?? "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^ALM\d{6}$/.test(c)).map((c) => [c, 1]),
  ));
  const [inicio, setInicio] = useState(1);
  const [busca, setBusca] = useState("");
  const [soMarcados, setSoMarcados] = useState(false);
  const [gerando, setGerando] = useState(false);
  useOcultarBarraInferior(true); // no celular, o rodapé "Gerar PDF" toma o lugar da barra

  // Itens em uso; um item fora de uso só aparece se chegou marcado pelo endereço.
  const itens = useMemo(() => (lista.dados ?? []).filter((i) => i.ativo || selecao.has(i.codigo)), [lista.dados, selecao]);
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  const visiveis = itens.filter((i) => (!soMarcados || selecao.has(i.codigo))
    && termos.every((t) => normalizar(`${i.nome} ${i.codigo} ${i.etiquetaMnt ?? ""}`).includes(t)));

  // Ordem da folha = ordem da lista; cada cópia ocupa uma posição.
  const escolhidos = itens.filter((i) => selecao.has(i.codigo));
  const sequencia = escolhidos.flatMap((i) => Array<ItemCadastro>(selecao.get(i.codigo)!).fill(i));
  const total = sequencia.length;
  const folhas = total === 0 ? 0 : Math.ceil((inicio - 1 + total) / POR_FOLHA);

  function alternar(codigo: string) {
    setSelecao((s) => {
      const n = new Map(s);
      if (n.has(codigo)) n.delete(codigo);
      else n.set(codigo, 1);
      return n;
    });
  }
  const mudarCopias = (codigo: string, delta: number) =>
    setSelecao((s) => new Map(s).set(codigo, Math.min(COPIAS_MAXIMO, Math.max(1, (s.get(codigo) ?? 1) + delta))));
  function marcar(filtro: (i: ItemCadastro) => boolean) {
    setSelecao((s) => {
      const n = new Map(s);
      for (const i of itens) if (i.ativo && filtro(i) && !n.has(i.codigo)) n.set(i.codigo, 1);
      return n;
    });
  }

  async function gerar() {
    if (total === 0 || gerando) return;
    const consulta = new URLSearchParams({
      codigos: escolhidos.map((i) => `${i.codigo}:${selecao.get(i.codigo)}`).join(","),
      inicio: String(inicio),
    });
    // Abre a aba já no toque (senão o navegador bloqueia como pop-up) e preenche quando o PDF chegar.
    const aba = window.open("", "_blank");
    setGerando(true);
    try {
      const resp = await fetch(`/api/etiquetas.pdf?${consulta}`, { credentials: "same-origin" });
      if (!resp.ok) {
        const corpo = resp.headers.get("content-type")?.includes("json") ? await resp.json() : null;
        throw new Error(corpo?.erro ?? `Erro ${resp.status} ao gerar o PDF.`);
      }
      const url = URL.createObjectURL(await resp.blob());
      if (aba) aba.location.href = url;
      else {
        const a = document.createElement("a");
        a.href = url;
        a.download = "etiquetas.pdf";
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
      avisar({ tipo: "sucesso", titulo: "PDF gerado", texto: `${plural(total, "etiqueta", "etiquetas")} em ${plural(folhas, "folha", "folhas")}. Imprima em tamanho real (100%).` });
    } catch (e) {
      aba?.close();
      avisar({ tipo: "erro", titulo: "Não foi possível gerar o PDF", texto: e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setGerando(false);
    }
  }

  const resumo = total === 0 ? "Nenhuma etiqueta escolhida"
    : `${plural(total, "etiqueta", "etiquetas")} · ${plural(escolhidos.length, "item", "itens")}`;

  return (
    <div className="etq">
      <div className="etq-topo">
        <Link to="/cadastro" className="voltar"><ChevronLeft size={20} aria-hidden /> Cadastro</Link>
        <h1 className="tela-titulo">Imprimir etiquetas</h1>
        <p className="etq-sub">Marque os itens e quantas etiquetas de cada. Folha A4 com 14 etiquetas de 99 × 38 mm.</p>
      </div>

      <div className="etq-grade">
        <section className="etq-selecao" aria-label="Itens">
          <div className="etq-selecao-topo">
            <label className="campo-busca">
              <Search size={20} aria-hidden />
              <input type="search" placeholder="Buscar nome, código ou etiqueta" aria-label="Buscar item"
                autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </label>
            <div className="etq-rapidos" role="group" aria-label="Marcar vários">
              <span>Marcar:</span>
              <button type="button" className="chip" onClick={() => marcar((i) => i.categoria === "EST")}>Todos de estoque</button>
              <button type="button" className="chip" onClick={() => marcar((i) => i.categoria === "MNT")}>Todos MNT</button>
              <button type="button" className="link" disabled={selecao.size === 0} onClick={() => { setSelecao(new Map()); setSoMarcados(false); }}>Desmarcar todos</button>
              <button type="button" className="chip etq-so-marcados" aria-pressed={soMarcados} disabled={selecao.size === 0 && !soMarcados}
                onClick={() => setSoMarcados((v) => !v)}>Só marcados ({selecao.size})</button>
            </div>
          </div>

          {lista.carregando && !lista.dados ? (
            <p className="etq-msg" role="status">Carregando itens…</p>
          ) : lista.erro && !lista.dados ? (
            <EstadoVazio icone={RefreshCw} titulo="Não foi possível carregar os itens">
              {lista.erro}{" "}
              <button type="button" className="link" onClick={() => void lista.recarregar()}>Tentar de novo</button>
            </EstadoVazio>
          ) : visiveis.length === 0 ? (
            <p className="etq-msg">{soMarcados ? "Nenhum item marcado." : busca ? "Nenhum item com essa busca." : "Nenhum item cadastrado ainda."}</p>
          ) : (
            <ul className="etq-lista">
              {visiveis.map((i) => {
                const copias = selecao.get(i.codigo);
                return (
                  <li key={i.codigo} className={copias ? "marcado" : undefined}>
                    <label>
                      <input type="checkbox" checked={!!copias} onChange={() => alternar(i.codigo)} />
                      <FotoItem src={i.foto} className="etq-mini" />
                      <span className="etq-nome">
                        <b>{i.nome}{i.categoria === "MNT" && <span className="mini-tag mnt">MNT</span>}</b>
                        <span className="cod">{i.codigo}{!i.ativo && " · fora de uso"}</span>
                      </span>
                    </label>
                    {copias && (
                      <div className="etq-copias" role="group" aria-label={`Etiquetas de ${i.nome}`}>
                        <button type="button" aria-label="Uma etiqueta a menos" disabled={copias <= 1} onClick={() => mudarCopias(i.codigo, -1)}>
                          <Minus size={20} aria-hidden />
                        </button>
                        <output aria-live="polite">{copias}</output>
                        <button type="button" aria-label="Uma etiqueta a mais" disabled={copias >= COPIAS_MAXIMO} onClick={() => mudarCopias(i.codigo, 1)}>
                          <Plus size={20} aria-hidden />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="etq-folha-bloco" aria-label="Folha">
          <div className="etq-resumo">
            <span aria-live="polite">{resumo}</span>
            {folhas > 0 && <span className="cod">{plural(folhas, "folha", "folhas")}</span>}
          </div>
          <Folha sequencia={sequencia} inicio={inicio} aoEscolher={setInicio} />
          <p className="etq-ajuda">
            <b>Folha já usada?</b> Toque na primeira etiqueta livre: as de antes ficam em branco.
            {inicio > 1 && <> Começando na <b>posição {inicio}</b>. <button type="button" className="link" onClick={() => setInicio(1)}>Usar a folha inteira</button></>}
          </p>
          <p className="etq-ajuda">Na impressão, escolha <b>tamanho real (100%)</b>, sem "ajustar à página".</p>
        </aside>
      </div>

      <div className="etq-rodape">
        <span className="etq-rodape-resumo">{resumo}</span>
        <button type="button" className="btn-ler prim" disabled={total === 0 || gerando} onClick={() => void gerar()}>
          <Printer size={20} aria-hidden /> {gerando ? "Gerando…" : "Gerar PDF"}
        </button>
      </div>
    </div>
  );
}

/** Prévia da primeira folha: posições 1–14, as puladas em branco; tocar escolhe onde começar. */
function Folha({ sequencia, inicio, aoEscolher }: { sequencia: ItemCadastro[]; inicio: number; aoEscolher: (p: number) => void }) {
  return (
    <div className="etq-folha" role="group" aria-label="Primeira folha: toque para escolher onde começar">
      {Array.from({ length: POR_FOLHA }, (_, k) => {
        const p = k + 1;
        const item = p >= inicio ? sequencia[p - inicio] : undefined;
        const pulada = p < inicio;
        return (
          <button key={p} type="button" className={`etq-pos${pulada ? " pulada" : ""}${p === inicio ? " inicio" : ""}`}
            aria-pressed={p === inicio} aria-label={`Começar na posição ${p}${item ? `: ${item.nome}` : pulada ? " (em branco)" : ""}`}
            onClick={() => aoEscolher(p)}>
            <span className="etq-pos-num" aria-hidden>{p}</span>
            {pulada ? (
              <span className="etq-pos-branco" aria-hidden>em branco</span>
            ) : item ? (
              <span className="etq-pos-etq" aria-hidden>
                <QrCode size={22} strokeWidth={1.6} />
                <span><b>{item.nome}</b><span>{item.codigo}</span>{item.categoria === "MNT" && <i>MNT · ORACLE</i>}</span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
