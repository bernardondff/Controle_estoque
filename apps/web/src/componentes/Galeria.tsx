import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, X } from "lucide-react";

export interface Foto {
  id: number;
  url: string;
}

/*
 * Galeria da ficha.
 * Desktop: foto grande + miniaturas. Celular: faixa com rolagem lateral e indicadores.
 * Toque/clique amplia em tela cheia. Fotos sempre inteiras (object-fit: contain):
 * a identificação da peça depende do detalhe, e há fotos em retrato e paisagem.
 */
export function Galeria({ fotos, nome }: { fotos: Foto[]; nome: string }) {
  const [atual, setAtual] = useState(0);
  const [ampliada, setAmpliada] = useState<number | null>(null);
  const faixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (atual >= fotos.length) setAtual(0);
  }, [fotos.length, atual]);

  if (fotos.length === 0) {
    return (
      <section className="galeria" aria-label="Fotos do item">
        <div className="galeria-vazia">
          <ImageOff size={32} aria-hidden />
          Sem foto cadastrada
        </div>
      </section>
    );
  }

  const total = fotos.length;
  const rotulo = (k: number) => `Foto ${k + 1} de ${total} de ${nome}`;

  function aoRolarFaixa() {
    const el = faixa.current;
    if (!el) return;
    const k = Math.round(el.scrollLeft / el.clientWidth);
    if (k !== atual && k >= 0 && k < total) setAtual(k);
  }

  return (
    <section className="galeria" aria-label="Fotos do item">
      {/* Desktop */}
      <div className="palco">
        <button type="button" className="palco-foto" onClick={() => setAmpliada(atual)} aria-label={`Ampliar ${rotulo(atual).toLowerCase()}`}>
          <img src={fotos[atual]?.url} alt={rotulo(atual)} />
        </button>
        <span className="palco-ampliar" aria-hidden><Maximize2 size={20} /></span>
        {total > 1 && <span className="contador" aria-hidden>{atual + 1} / {total}</span>}
      </div>
      {total > 1 && (
        <div className="miniaturas">
          {fotos.map((f, k) => (
            <button key={f.id} type="button" aria-label={rotulo(k)} aria-current={k === atual} onClick={() => setAtual(k)}>
              <img src={f.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {/* Celular */}
      <div className="faixa" ref={faixa} onScroll={aoRolarFaixa}>
        {fotos.map((f, k) => (
          <button key={f.id} type="button" aria-label={`Ampliar ${rotulo(k).toLowerCase()}`} onClick={() => setAmpliada(k)}>
            <img src={f.url} alt={rotulo(k)} loading={k === 0 ? "eager" : "lazy"} />
          </button>
        ))}
      </div>
      {total > 1 && (
        <div className="pontos" aria-hidden>
          {fotos.map((f, k) => <i key={f.id} className={k === atual ? "at" : ""} />)}
        </div>
      )}

      {ampliada !== null && (
        <FotoAmpliada fotos={fotos} inicial={ampliada} rotulo={rotulo} aoFechar={(k) => { setAtual(k); setAmpliada(null); }} />
      )}
    </section>
  );
}

function FotoAmpliada({
  fotos, inicial, rotulo, aoFechar,
}: { fotos: Foto[]; inicial: number; rotulo: (k: number) => string; aoFechar: (k: number) => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const trilho = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(inicial);
  const total = fotos.length;

  useEffect(() => {
    const d = dialogo.current!;
    d.showModal();
    const t = trilho.current!;
    t.scrollLeft = inicial * t.clientWidth;
  }, [inicial]);

  function irPara(n: number) {
    const alvo = Math.max(0, Math.min(total - 1, n));
    const t = trilho.current!;
    t.scrollTo({ left: alvo * t.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setK(alvo);
  }

  return (
    <dialog
      ref={dialogo}
      className="ampliada"
      aria-label={rotulo(k)}
      onClose={() => aoFechar(k)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") irPara(k + 1);
        if (e.key === "ArrowLeft") irPara(k - 1);
      }}
    >
      <div
        className="ampliada-trilho"
        ref={trilho}
        onScroll={(e) => {
          const el = e.currentTarget;
          const n = Math.round(el.scrollLeft / el.clientWidth);
          if (n !== k) setK(n);
        }}
      >
        {fotos.map((f, n) => <img key={f.id} src={f.url} alt={rotulo(n)} />)}
      </div>
      <button type="button" className="ampliada-fechar" aria-label="Fechar foto" onClick={() => dialogo.current?.close()} autoFocus>
        <X size={24} aria-hidden />
      </button>
      {total > 1 && (
        <>
          <button type="button" className="ampliada-nav ant" aria-label="Foto anterior" disabled={k === 0} onClick={() => irPara(k - 1)}>
            <ChevronLeft size={28} aria-hidden />
          </button>
          <button type="button" className="ampliada-nav prox" aria-label="Próxima foto" disabled={k === total - 1} onClick={() => irPara(k + 1)}>
            <ChevronRight size={28} aria-hidden />
          </button>
          <span className="ampliada-contador" aria-live="polite">{k + 1} / {total}</span>
        </>
      )}
    </dialog>
  );
}
