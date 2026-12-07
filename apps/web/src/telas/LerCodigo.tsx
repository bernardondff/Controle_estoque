import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import {
  Camera, CameraOff, Check, Flashlight, FlashlightOff, ImageUp, Keyboard, LoaderCircle, ScanLine, Search, TriangleAlert,
} from "lucide-react";
import { FotoItem } from "../componentes/FotoItem";
import { canvasDaFoto, obterDecodificador, quadroDoVideo } from "../leitura/decodificador";
import { resolverLeitura, type ItemLido } from "../leitura/resolver";
import { useCamera, type MotivoSemCamera } from "../leitura/useCamera";

type Estado =
  | { tipo: "procurando" }
  | { tipo: "consultando"; mensagem: string }
  | { tipo: "lido"; item: ItemLido }
  | { tipo: "nao-encontrado"; lido: string }
  | { tipo: "sem-codigo" }
  | { tipo: "erro"; mensagem: string; lido?: string };

type Fonte = "camera" | "foto" | "digitado";

const INTERVALO_QUADROS_MS = 180;
const PAUSA_CONFIRMACAO_MS = 700; // tempo para ver foto + nome + código antes de abrir a ficha (RN09)

/*
 * Tela "Ler código" (CLAUDE.md §8, fluxo de saída passo 1).
 * Câmera ao vivo quando o navegador permite; senão, foto da etiqueta.
 * O campo aceita digitação e leitor USB (que digita + Enter).
 * Ao ler, a ficha do item abre sozinha.
 */
export function LerCodigo() {
  const navegar = useNavigate();
  const video = useRef<HTMLVideoElement>(null);
  const entradaArquivo = useRef<HTMLInputElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const montado = useRef(true);
  const abrirDepois = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [estado, setEstado] = useState<Estado>({ tipo: "procurando" });
  const [texto, setTexto] = useState("");
  const [arrastando, setArrastando] = useState(false);

  const camera = useCamera(video, true);
  const procurando = estado.tipo === "procurando";
  const camAtiva = camera.estado.status === "ativa";
  const semCamera = camera.estado.status === "indisponivel";

  useEffect(() => {
    montado.current = true;
    // No computador o foco vai para o campo, pronto para o leitor USB. No celular não (abriria o teclado).
    if (matchMedia("(min-width: 640px)").matches) campo.current?.focus();
    return () => {
      montado.current = false;
      clearTimeout(abrirDepois.current);
    };
  }, []);

  async function tratar(lido: string, fonte: Fonte) {
    setEstado({ tipo: "consultando", mensagem: "Consultando o código…" });
    const r = await resolverLeitura(lido);
    if (!montado.current) return;
    if (r.tipo === "item") {
      if (fonte === "digitado") {
        navegar(`/itens/${r.item.codigo}`);
        return;
      }
      navigator.vibrate?.(60);
      setEstado({ tipo: "lido", item: r.item });
      abrirDepois.current = setTimeout(() => navegar(`/itens/${r.item.codigo}`), PAUSA_CONFIRMACAO_MS);
    } else if (r.tipo === "nao-encontrado") {
      setEstado({ tipo: "nao-encontrado", lido: r.lido });
    } else {
      setEstado({ tipo: "erro", mensagem: r.mensagem, lido });
    }
  }

  // Varredura dos quadros da câmera enquanto procura.
  useEffect(() => {
    if (!camAtiva || !procurando) return;
    let parar = false;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const canvas = document.createElement("canvas");

    obterDecodificador().then(
      (decodificador) => {
        const passo = async () => {
          if (parar) return;
          if (video.current && quadroDoVideo(video.current, canvas)) {
            const lido = await decodificador.decodificar(canvas).catch(() => null);
            if (parar) return;
            if (lido) {
              void tratar(lido, "camera");
              return;
            }
          }
          espera = setTimeout(passo, INTERVALO_QUADROS_MS);
        };
        void passo();
      },
      () => {
        if (!parar) setEstado({ tipo: "erro", mensagem: "Não foi possível carregar o leitor de códigos. Verifique a conexão." });
      },
    );

    return () => {
      parar = true;
      clearTimeout(espera);
    };
  }, [camAtiva, procurando]); // eslint-disable-line react-hooks/exhaustive-deps

  async function lerFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      setEstado({ tipo: "erro", mensagem: "Escolha um arquivo de imagem (foto da etiqueta)." });
      return;
    }
    setEstado({ tipo: "consultando", mensagem: "Lendo a foto…" });
    try {
      const [decodificador, canvas] = await Promise.all([obterDecodificador(), canvasDaFoto(arquivo)]);
      const lido = await decodificador.decodificar(canvas, true);
      if (!montado.current) return;
      if (lido) void tratar(lido, "foto");
      else setEstado({ tipo: "sem-codigo" });
    } catch {
      if (montado.current) setEstado({ tipo: "erro", mensagem: "Não foi possível abrir a foto. Tente outra." });
    }
  }

  function enviarDigitado(e: FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) {
      campo.current?.focus();
      return;
    }
    void tratar(t, "digitado");
  }

  function abrirFoto() {
    entradaArquivo.current?.click();
  }

  function lerDeNovo() {
    setEstado({ tipo: "procurando" });
  }

  function digitar() {
    setEstado({ tipo: "procurando" });
    campo.current?.focus();
  }

  function aoSoltar(e: DragEvent) {
    e.preventDefault();
    setArrastando(false);
    void lerFoto(e.dataTransfer.files[0]);
  }

  const mostrarFoto = !texto && !semCamera; // no celular, "Foto" dá lugar a "Abrir" quando há texto

  return (
    <div className="tela-ler">
      <h1 className="tela-titulo ler-titulo">Ler código</h1>
      <div className="ler-grade">
        <section className="ler-camera" aria-label="Câmera">
          <video ref={video} playsInline muted aria-hidden className={camAtiva ? undefined : "oculto"} />

          {camAtiva && (
            <>
              <div className={`mira${estado.tipo === "lido" ? " lido" : ""}`} aria-hidden>
                <i /><i /><i /><i />
              </div>
              {procurando && (
                <p className="mira-instr">
                  Aponte para a etiqueta
                  <small>QR Code ou código de barras</small>
                </p>
              )}
              {camera.temLanterna && (
                <button
                  type="button"
                  className="btn-redondo ler-lanterna"
                  aria-pressed={camera.lanterna}
                  aria-label={camera.lanterna ? "Desligar lanterna" : "Ligar lanterna"}
                  onClick={() => void camera.alternarLanterna()}
                >
                  {camera.lanterna ? <FlashlightOff size={22} aria-hidden /> : <Flashlight size={22} aria-hidden />}
                </button>
              )}
            </>
          )}

          {(camera.estado.status === "iniciando" || camera.estado.status === "desligada") && procurando && (
            <p className="ler-ligando">
              Ligando a câmera…
              <small>Se o navegador perguntar, toque em Permitir.</small>
            </p>
          )}

          {camera.estado.status === "indisponivel" && procurando && (
            <SemCamera motivo={camera.estado.motivo} aoTirarFoto={abrirFoto} aoTentarDeNovo={camera.tentarDeNovo} />
          )}

          {estado.tipo === "consultando" && (
            <p className="ler-consultando" role="status">
              <LoaderCircle className="gira" size={22} aria-hidden />
              {estado.mensagem}
            </p>
          )}

          {estado.tipo === "lido" && (
            <div className="ler-faixa" role="status">
              <FotoItem src={estado.item.foto} className="ler-faixa-foto" />
              <div className="ler-faixa-id">
                <b>{estado.item.nome}</b>
                <span>{estado.item.codigo}</span>
              </div>
              <span className="ler-abrindo"><Check size={18} aria-hidden />Abrindo</span>
            </div>
          )}

          {estado.tipo === "nao-encontrado" && (
            <Folha titulo="Nenhum item com este código">
              <p className="ler-lido">Lido: {estado.lido}</p>
              <p>A etiqueta pode não ser do almoxarifado. Procure o item pelo nome ou pela foto.</p>
              <div className="folha-botoes">
                <button type="button" className="btn-ler sec" onClick={() => navegar("/", { state: { focarBusca: true } })}>
                  <Search size={20} aria-hidden />Buscar item
                </button>
                <button type="button" className="btn-ler prim" onClick={lerDeNovo} autoFocus>
                  <ScanLine size={20} aria-hidden />Ler de novo
                </button>
              </div>
            </Folha>
          )}

          {estado.tipo === "sem-codigo" && (
            <Folha titulo="Nenhum código encontrado na foto">
              <p>Fotografe só a etiqueta, de perto, com boa luz e sem reflexo.</p>
              <div className="folha-botoes">
                <button type="button" className="btn-ler sec" onClick={digitar}>
                  <Keyboard size={20} aria-hidden />Digitar código
                </button>
                <button type="button" className="btn-ler prim" onClick={abrirFoto} autoFocus>
                  <Camera size={20} aria-hidden />Outra foto
                </button>
              </div>
            </Folha>
          )}

          {estado.tipo === "erro" && (
            <Folha titulo="Não foi possível ler o código">
              <p>{estado.mensagem}</p>
              <div className="folha-botoes">
                <button type="button" className="btn-ler sec" onClick={lerDeNovo}>
                  <ScanLine size={20} aria-hidden />Ler de novo
                </button>
                {estado.lido && (
                  <button type="button" className="btn-ler prim" onClick={() => void tratar(estado.lido!, "camera")} autoFocus>
                    Tentar de novo
                  </button>
                )}
              </div>
            </Folha>
          )}
        </section>

        <div className="ler-lateral">
          <section className="ler-cartao">
            <h2 className="so-desk">Leitor USB ou digitação</h2>
            <p className="so-desk">Clique no campo e passe o leitor na etiqueta, ou digite o código ALM.</p>
            <form className="ler-digitar" onSubmit={enviarDigitado}>
              <label>
                <Keyboard size={20} aria-hidden />
                <input
                  ref={campo}
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="go"
                  placeholder="Digitar código"
                  aria-label="Código do item ou da etiqueta"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                />
              </label>
              <button type="submit" className={`btn-ler prim${mostrarFoto ? " so-desk" : ""}`}>Abrir</button>
              {mostrarFoto && (
                <button type="button" className="btn-ler sec so-cel" onClick={abrirFoto}>
                  <Camera size={20} aria-hidden />Foto
                </button>
              )}
            </form>
          </section>

          <section className="ler-cartao so-desk">
            <h2>Foto da etiqueta</h2>
            <p>Para uma foto que já está no computador.</p>
            <label
              htmlFor="ler-arquivo"
              className={`ler-solta${arrastando ? " arrastando" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setArrastando(true); }}
              onDragLeave={() => setArrastando(false)}
              onDrop={aoSoltar}
            >
              <ImageUp size={28} aria-hidden />
              <span>Arraste a imagem aqui ou <u>escolha o arquivo</u></span>
            </label>
          </section>
        </div>
      </div>

      <input
        id="ler-arquivo"
        ref={entradaArquivo}
        type="file"
        accept="image/*"
        capture="environment"
        className="so-leitor-tela"
        tabIndex={-1}
        onChange={(e) => {
          void lerFoto(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function Folha({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="ler-folha" role="alert">
      <h2><TriangleAlert size={22} aria-hidden />{titulo}</h2>
      {children}
    </div>
  );
}

const TEXTO_SEM_CAMERA: Record<MotivoSemCamera, { titulo: string; texto: string }> = {
  inseguro: {
    titulo: "Câmera ao vivo indisponível neste endereço",
    texto: "O navegador só libera a câmera em conexão segura (https). Tire uma foto da etiqueta: o código é lido da foto.",
  },
  negada: {
    titulo: "Câmera ao vivo bloqueada",
    texto: "O navegador não liberou a câmera. Tire uma foto da etiqueta: o código é lido da foto.",
  },
  "sem-camera": {
    titulo: "Nenhuma câmera encontrada",
    texto: "Use o leitor USB, digite o código ou envie uma foto da etiqueta.",
  },
  ocupada: {
    titulo: "A câmera está em uso por outro aplicativo",
    texto: "Feche o outro aplicativo e tente de novo, ou tire uma foto da etiqueta.",
  },
  erro: {
    titulo: "Não foi possível ligar a câmera",
    texto: "Tente de novo ou tire uma foto da etiqueta: o código é lido da foto.",
  },
};

function SemCamera({ motivo, aoTirarFoto, aoTentarDeNovo }: { motivo: MotivoSemCamera; aoTirarFoto: () => void; aoTentarDeNovo: () => void }) {
  const { titulo, texto } = TEXTO_SEM_CAMERA[motivo];
  return (
    <div className="ler-sem-camera">
      <span className="ler-sem-camera-icone"><CameraOff size={30} aria-hidden /></span>
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <button type="button" className="btn-ler prim grande so-cel" onClick={aoTirarFoto}>
        <Camera size={22} aria-hidden />Tirar foto da etiqueta
      </button>
      {(motivo === "ocupada" || motivo === "erro" || motivo === "negada") && (
        <button type="button" className="link" onClick={aoTentarDeNovo}>Tentar ligar a câmera de novo</button>
      )}
      {motivo === "negada" && (
        <details className="ler-ajuda">
          <summary>Como liberar a câmera</summary>
          <p>
            Android (Chrome): toque no ícone ao lado do endereço › Permissões › Câmera › Permitir.
            iPhone: Ajustes › Apps › Safari › Câmera › Permitir. Depois, toque em “Tentar ligar a câmera de novo”.
          </p>
        </details>
      )}
    </div>
  );
}
