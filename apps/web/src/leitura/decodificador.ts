/*
 * Decodificação de QR Code e Code 128 (CLAUDE.md §7).
 * Usa o BarcodeDetector nativo quando o navegador oferece (Chrome no Android);
 * senão carrega o @zxing/browser sob demanda (iPhone, Windows, Firefox).
 * Também aceita EAN-13 só para avisar "nenhum item com este código"
 * quando alguém lê o código de barras do fabricante por engano.
 */

export interface Decodificador {
  /** Texto do primeiro código achado na imagem, ou null. */
  decodificar(imagem: HTMLCanvasElement, intenso?: boolean): Promise<string | null>;
  origem: "nativo" | "zxing";
}

interface DetectorNativo {
  detect(fonte: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
interface ClasseDetectorNativo {
  new (opcoes: { formats: string[] }): DetectorNativo;
  getSupportedFormats(): Promise<string[]>;
}

const FORMATOS_NATIVOS = ["qr_code", "code_128", "ean_13"];

let promessa: Promise<Decodificador> | null = null;

export function obterDecodificador(): Promise<Decodificador> {
  promessa ??= criar().catch((e) => {
    promessa = null; // permite tentar de novo (ex.: falha de rede ao baixar o zxing)
    throw e;
  });
  return promessa;
}

async function criar(): Promise<Decodificador> {
  const Nativo = (globalThis as { BarcodeDetector?: ClasseDetectorNativo }).BarcodeDetector;
  if (Nativo) {
    try {
      const suportados = await Nativo.getSupportedFormats();
      if (suportados.includes("qr_code") && suportados.includes("code_128")) {
        const detector = new Nativo({ formats: FORMATOS_NATIVOS.filter((f) => suportados.includes(f)) });
        return {
          origem: "nativo",
          async decodificar(imagem) {
            const achados = await detector.detect(imagem);
            return achados[0]?.rawValue ?? null;
          },
        };
      }
    } catch {
      // segue para o zxing
    }
  }

  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
    import("@zxing/browser"),
    import("@zxing/library"),
  ]);
  const formatos = [BarcodeFormat.QR_CODE, BarcodeFormat.CODE_128, BarcodeFormat.EAN_13];
  const rapido = new BrowserMultiFormatReader(new Map([[DecodeHintType.POSSIBLE_FORMATS, formatos]]));
  // "Intenso" (TRY_HARDER) é mais lento: só para foto, que é decodificada uma vez.
  const intensoLeitor = new BrowserMultiFormatReader(
    new Map<number, unknown>([
      [DecodeHintType.POSSIBLE_FORMATS, formatos],
      [DecodeHintType.TRY_HARDER, true],
    ]),
  );
  return {
    origem: "zxing",
    async decodificar(imagem, intenso = false) {
      try {
        return (intenso ? intensoLeitor : rapido).decodeFromCanvas(imagem).getText();
      } catch {
        return null; // NotFoundException: nenhum código neste quadro
      }
    },
  };
}

/** Copia o quadro atual do vídeo para o canvas, reduzindo para no máximo `maximo` px. */
export function quadroDoVideo(video: HTMLVideoElement, canvas: HTMLCanvasElement, maximo = 960): boolean {
  const { videoWidth: l, videoHeight: a } = video;
  if (!l || !a) return false;
  desenhar(canvas, video, l, a, maximo);
  return true;
}

/** Carrega a foto escolhida/tirada num canvas (respeitando a orientação EXIF). */
export async function canvasDaFoto(arquivo: File, maximo = 1600): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  try {
    const bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
    desenhar(canvas, bitmap, bitmap.width, bitmap.height, maximo);
    bitmap.close();
  } catch {
    // Navegadores sem createImageBitmap para este formato: via <img>.
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      desenhar(canvas, img, img.naturalWidth, img.naturalHeight, maximo);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return canvas;
}

function desenhar(canvas: HTMLCanvasElement, fonte: CanvasImageSource, l: number, a: number, maximo: number) {
  const escala = Math.min(1, maximo / Math.max(l, a));
  canvas.width = Math.round(l * escala);
  canvas.height = Math.round(a * escala);
  canvas.getContext("2d", { willReadFrequently: true })!.drawImage(fonte, 0, 0, canvas.width, canvas.height);
}
