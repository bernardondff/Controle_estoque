import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Camera, RotateCcw, Star, Trash2, X } from "lucide-react";
import { api, enviarArquivo, ErroApi } from "../api";
import { useAvisar } from "../avisos";
import type { FotoCadastro } from "../tipos";

/*
 * Fotos do item no cadastro (Administrador). A primeira é a principal: aparece na lista,
 * nas confirmações de movimentação e na etiqueta (RN09: foto + código sempre visíveis).
 * - Item novo: as fotos escolhidas ficam numa fila e são enviadas logo depois de cadastrar.
 * - Item existente: cada foto é enviada na hora, com progresso.
 * O servidor reduz para ~1200 px e < 300 KB; aqui vai o arquivo original.
 */

export const MAXIMO_FOTOS = 8;
const TAMANHO_MAXIMO = 15 * 1024 * 1024;

export interface FotoNaFila {
  chave: string;
  arquivo: File;
  previa: string; // URL local (blob:) para a miniatura
}

interface Envio extends FotoNaFila {
  progresso: number;
  erro?: string;
}

let contador = 0;
const novaChave = () => `f${Date.now()}-${contador++}`;

/** Filtra o que o servidor recusaria de cara e respeita o limite de fotos. */
function separarArquivos(lista: FileList | null, vagas: number, avisar: ReturnType<typeof useAvisar>): File[] {
  const arquivos = [...(lista ?? [])];
  const imagens = arquivos.filter((a) => a.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(a.name));
  const pesados = imagens.filter((a) => a.size > TAMANHO_MAXIMO);
  const validos = imagens.filter((a) => a.size <= TAMANHO_MAXIMO);
  if (imagens.length < arquivos.length) avisar({ tipo: "erro", titulo: "Arquivo ignorado", texto: "Só fotos podem ser enviadas." });
  if (pesados.length) avisar({ tipo: "erro", titulo: "Foto grande demais", texto: "O limite é 15 MB por foto." });
  if (validos.length > vagas) {
    avisar({
      tipo: "erro",
      titulo: `Cabem só mais ${vagas} ${vagas === 1 ? "foto" : "fotos"}`,
      texto: `Cada item pode ter até ${MAXIMO_FOTOS} fotos.`,
    });
  }
  return validos.slice(0, Math.max(0, vagas));
}

function BotaoAdicionar({ vagas, aoEscolher }: { vagas: number; aoEscolher: (arquivos: FileList | null) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  if (vagas <= 0) {
    return <p className="fotos-cheio">Limite de {MAXIMO_FOTOS} fotos atingido. Remova uma para adicionar outra.</p>;
  }
  return (
    <>
      {/* Sem "capture": no tablet o sistema oferece câmera ou galeria; "multiple" aceita várias. */}
      <input ref={entrada} type="file" accept="image/*" multiple hidden
        onChange={(e) => { aoEscolher(e.target.files); e.target.value = ""; }} />
      <button type="button" className="foto-adicionar" onClick={() => entrada.current?.click()}>
        <Camera size={28} aria-hidden />
        Adicionar fotos
        <small>câmera ou galeria · várias de uma vez</small>
      </button>
    </>
  );
}

/* ---------------- Item novo: fila local ---------------- */

export function FotosNaFila({ fila, aoMudar }: { fila: FotoNaFila[]; aoMudar: Dispatch<SetStateAction<FotoNaFila[]>> }) {
  const avisar = useAvisar();
  const filaRef = useRef(fila);
  filaRef.current = fila;
  // Libera as miniaturas locais ao sair da tela.
  useEffect(() => () => filaRef.current.forEach((f) => URL.revokeObjectURL(f.previa)), []);

  function adicionar(lista: FileList | null) {
    const novos = separarArquivos(lista, MAXIMO_FOTOS - fila.length, avisar);
    aoMudar((f) => [...f, ...novos.map((arquivo) => ({ chave: novaChave(), arquivo, previa: URL.createObjectURL(arquivo) }))]);
  }

  function remover(chave: string) {
    aoMudar((f) => {
      const alvo = f.find((x) => x.chave === chave);
      if (alvo) URL.revokeObjectURL(alvo.previa);
      return f.filter((x) => x.chave !== chave);
    });
  }

  const principal = (chave: string) => aoMudar((f) => [...f.filter((x) => x.chave === chave), ...f.filter((x) => x.chave !== chave)]);

  return (
    <div className="fotos-grade">
      {fila.map((f, i) => (
        <figure key={f.chave} className="foto-cad">
          {i === 0 && <span className="foto-principal">Principal</span>}
          <img src={f.previa} alt={`Foto ${i + 1} (ainda não enviada)`} />
          <div className="foto-acoes">
            {i > 0 && (
              <button type="button" onClick={() => principal(f.chave)}>
                <Star size={18} aria-hidden /> Principal
              </button>
            )}
            <button type="button" className="perigo" onClick={() => remover(f.chave)} aria-label={`Tirar a foto ${i + 1}`}>
              <X size={18} aria-hidden /> {i === 0 && "Tirar"}
            </button>
          </div>
        </figure>
      ))}
      <BotaoAdicionar vagas={MAXIMO_FOTOS - fila.length} aoEscolher={adicionar} />
    </div>
  );
}

/** Envia a fila (em ordem: a primeira vira a principal). Devolve as que falharam. */
export async function enviarFila(
  codigo: string,
  fila: FotoNaFila[],
  aoAvancar?: (enviadas: number) => void,
): Promise<{ enviadas: number; falhas: { nome: string; erro: string }[] }> {
  const falhas: { nome: string; erro: string }[] = [];
  let enviadas = 0;
  for (const f of fila) {
    try {
      await enviarArquivo<FotoCadastro>(`/itens/${codigo}/fotos`, f.arquivo);
      enviadas++;
      aoAvancar?.(enviadas);
    } catch (e) {
      falhas.push({ nome: f.arquivo.name, erro: e instanceof Error ? e.message : "Erro ao enviar." });
    }
  }
  return { enviadas, falhas };
}

/* ---------------- Item existente: envio imediato ---------------- */

export function FotosDoItem({ codigo, fotos, aoMudar }: {
  codigo: string;
  fotos: FotoCadastro[];
  aoMudar: Dispatch<SetStateAction<FotoCadastro[]>>;
}) {
  const avisar = useAvisar();
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [confirmando, setConfirmando] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const ativos = envios.filter((e) => !e.erro).length;

  useEffect(() => () => envios.forEach((e) => URL.revokeObjectURL(e.previa)), []); // eslint-disable-line react-hooks/exhaustive-deps

  async function enviar(envio: Envio) {
    const atualizar = (m: Partial<Envio>) => setEnvios((l) => l.map((e) => (e.chave === envio.chave ? { ...e, ...m } : e)));
    try {
      const foto = await enviarArquivo<FotoCadastro>(`/itens/${codigo}/fotos`, envio.arquivo, (p) => atualizar({ progresso: p }));
      aoMudar((f) => [...f, foto]);
      URL.revokeObjectURL(envio.previa);
      setEnvios((l) => l.filter((e) => e.chave !== envio.chave));
    } catch (e) {
      atualizar({ erro: e instanceof Error ? e.message : "Erro ao enviar.", progresso: 0 });
    }
  }

  async function adicionar(lista: FileList | null) {
    const novos = separarArquivos(lista, MAXIMO_FOTOS - fotos.length - ativos, avisar).map(
      (arquivo): Envio => ({ chave: novaChave(), arquivo, previa: URL.createObjectURL(arquivo), progresso: 0 }),
    );
    setEnvios((l) => [...l, ...novos]);
    for (const n of novos) await enviar(n); // uma por vez: mais estável no Wi-Fi do almoxarifado
  }

  function descartar(chave: string) {
    setEnvios((l) => {
      const alvo = l.find((e) => e.chave === chave);
      if (alvo) URL.revokeObjectURL(alvo.previa);
      return l.filter((e) => e.chave !== chave);
    });
  }

  async function remover(id: number) {
    setOcupado(id);
    try {
      await api(`/itens/${codigo}/fotos/${id}`, { method: "DELETE" });
      aoMudar((f) => f.filter((x) => x.id !== id));
      avisar({ tipo: "sucesso", titulo: "Foto removida" });
    } catch (e) {
      avisar({ tipo: "erro", titulo: "Não foi possível remover a foto", texto: e instanceof ErroApi ? e.message : undefined });
    } finally {
      setOcupado(null);
      setConfirmando(null);
    }
  }

  async function principal(id: number) {
    setOcupado(id);
    try {
      await api(`/itens/${codigo}/fotos/${id}/principal`, { method: "POST" });
      aoMudar((f) => [...f.filter((x) => x.id === id), ...f.filter((x) => x.id !== id)]);
    } catch (e) {
      avisar({ tipo: "erro", titulo: "Não foi possível trocar a foto principal", texto: e instanceof ErroApi ? e.message : undefined });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="fotos-grade">
      {fotos.map((f, i) => (
        <figure key={f.id} className="foto-cad" aria-busy={ocupado === f.id}>
          {i === 0 && <span className="foto-principal">Principal</span>}
          <img src={f.url} alt={`Foto ${i + 1}`} loading="lazy" />
          {confirmando === f.id ? (
            <div className="foto-acoes confirmar" role="group" aria-label="Confirmar remoção">
              <span>Remover?</span>
              <button type="button" className="perigo" disabled={ocupado === f.id} onClick={() => void remover(f.id)}>Sim</button>
              <button type="button" onClick={() => setConfirmando(null)}>Não</button>
            </div>
          ) : (
            <div className="foto-acoes">
              {i > 0 && (
                <button type="button" disabled={ocupado !== null} onClick={() => void principal(f.id)}>
                  <Star size={18} aria-hidden /> Principal
                </button>
              )}
              <button type="button" className="perigo" disabled={ocupado !== null} onClick={() => setConfirmando(f.id)}
                aria-label={`Remover a foto ${i + 1}`}>
                <Trash2 size={18} aria-hidden /> {i === 0 && "Remover"}
              </button>
            </div>
          )}
        </figure>
      ))}

      {envios.map((e) => (
        <figure key={e.chave} className={`foto-cad enviando${e.erro ? " falhou" : ""}`}>
          <img src={e.previa} alt="Foto sendo enviada" />
          {e.erro ? (
            <>
              <p className="foto-erro" role="alert">{e.erro}</p>
              <div className="foto-acoes">
                <button type="button" onClick={() => { setEnvios((l) => l.map((x) => (x.chave === e.chave ? { ...x, erro: undefined } : x))); void enviar({ ...e, erro: undefined }); }}>
                  <RotateCcw size={18} aria-hidden /> Tentar de novo
                </button>
                <button type="button" className="perigo" onClick={() => descartar(e.chave)} aria-label="Descartar foto">
                  <X size={18} aria-hidden />
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="foto-progresso" role="progressbar" aria-label="Enviando foto" aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.round(e.progresso * 100)}>
                <i style={{ width: `${Math.max(5, e.progresso * 100)}%` }} />
              </span>
              <div className="foto-acoes"><button type="button" disabled>{e.progresso >= 1 ? "Processando…" : "Enviando…"}</button></div>
            </>
          )}
        </figure>
      ))}

      <BotaoAdicionar vagas={MAXIMO_FOTOS - fotos.length - ativos} aoEscolher={(l) => void adicionar(l)} />
    </div>
  );
}
