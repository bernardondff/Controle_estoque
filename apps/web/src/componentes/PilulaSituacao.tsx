import { ShieldCheck } from "lucide-react";
import type { Situacao } from "../tipos";

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  zerado: "Zerado",
  critico: "Crítico",
  repor: "Repor",
  excesso: "Acima do máximo",
  ok: "Em estoque",
};

// Cor nunca é a única indicação: a pílula sempre tem texto.
export function PilulaSituacao({ situacao }: { situacao: Situacao }) {
  return <span className={`pilula p-${situacao}`}>{ROTULO_SITUACAO[situacao]}</span>;
}

/** RF17: o item exige aprovação para saída e transferência. */
export function PilulaAprovacao() {
  return (
    <span className="pilula p-aprovacao" title="Saída e transferência ficam aguardando aprovação do Administrador">
      <ShieldCheck size={14} aria-hidden /> Saída com aprovação
    </span>
  );
}
