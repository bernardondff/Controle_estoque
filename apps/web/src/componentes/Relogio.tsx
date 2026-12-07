import { useEffect, useState } from "react";

const FUSO = "America/Sao_Paulo";
const fmtData = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" });
const fmtHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

export function Relogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <time className="relogio" dateTime={agora.toISOString()}>
      {fmtData.format(agora)}
      <small>{fmtHora.format(agora)}</small>
    </time>
  );
}
