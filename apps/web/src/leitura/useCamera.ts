import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

export type MotivoSemCamera = "inseguro" | "negada" | "sem-camera" | "ocupada" | "erro";

export type EstadoCamera =
  | { status: "desligada" }
  | { status: "iniciando" }
  | { status: "ativa" }
  | { status: "indisponivel"; motivo: MotivoSemCamera };

/*
 * Liga a câmera traseira no <video> enquanto `ligada` for true e a aba estiver visível.
 * A câmera ao vivo só existe em contexto seguro (https ou localhost).
 */
export function useCamera(video: RefObject<HTMLVideoElement | null>, ligada: boolean) {
  const [estado, setEstado] = useState<EstadoCamera>({ status: "desligada" });
  const [visivel, setVisivel] = useState(() => document.visibilityState === "visible");
  const [tentativa, setTentativa] = useState(0);
  const [temLanterna, setTemLanterna] = useState(false);
  const [lanterna, setLanterna] = useState(false);
  const trilha = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    const aoMudar = () => setVisivel(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, []);

  useEffect(() => {
    if (!ligada || !visivel) {
      setEstado({ status: "desligada" });
      return;
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setEstado({ status: "indisponivel", motivo: "inseguro" });
      return;
    }

    let cancelado = false;
    let fluxo: MediaStream | null = null;
    setEstado({ status: "iniciando" });

    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then(async (f) => {
        fluxo = f;
        if (cancelado || !video.current) return;
        video.current.srcObject = f;
        await video.current.play().catch(() => {});
        if (cancelado) return;
        const t = f.getVideoTracks()[0] ?? null;
        trilha.current = t;
        const capacidades = (t?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTemLanterna(capacidades.torch === true);
        setLanterna(false);
        setEstado({ status: "ativa" });
      })
      .catch((e: unknown) => {
        if (cancelado) return;
        const nome = e instanceof DOMException ? e.name : "";
        const motivo: MotivoSemCamera =
          nome === "NotAllowedError" || nome === "SecurityError" ? "negada"
          : nome === "NotFoundError" || nome === "OverconstrainedError" ? "sem-camera"
          : nome === "NotReadableError" || nome === "AbortError" ? "ocupada"
          : "erro";
        setEstado({ status: "indisponivel", motivo });
      });

    return () => {
      cancelado = true;
      fluxo?.getTracks().forEach((t) => t.stop());
      trilha.current = null;
      setTemLanterna(false);
      if (video.current) video.current.srcObject = null;
    };
  }, [ligada, visivel, tentativa, video]);

  const alternarLanterna = useCallback(async () => {
    const t = trilha.current;
    if (!t) return;
    const novo = !lanterna;
    try {
      await t.applyConstraints({ advanced: [{ torch: novo } as MediaTrackConstraintSet] });
      setLanterna(novo);
    } catch {
      setTemLanterna(false);
    }
  }, [lanterna]);

  const tentarDeNovo = useCallback(() => setTentativa((n) => n + 1), []);

  return { estado, temLanterna, lanterna, alternarLanterna, tentarDeNovo };
}
