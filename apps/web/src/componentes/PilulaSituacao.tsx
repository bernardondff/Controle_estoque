import type { Situacao } from "../tipos";

const ROTULO: Record<Situacao, string> = { ok: "OK", critico: "Crítico", zerado: "Zerado" };

// Cor nunca é a única indicação: a pílula sempre tem texto.
export function PilulaSituacao({ situacao }: { situacao: Situacao }) {
  return <span className={`pilula p-${situacao}`}>{ROTULO[situacao]}</span>;
}
