import { Check, Circle } from "lucide-react";

export const SENHA_MINIMO = 8;

// Mesmas regras do servidor (apps/api/src/auth/senha.ts); a da senha atual/provisória só o servidor confere.
export function regrasSenha(nova: string, repetida: string, matricula: string) {
  return [
    { ok: nova.length >= SENHA_MINIMO, texto: `Pelo menos ${SENHA_MINIMO} caracteres` },
    { ok: nova.length > 0 && nova.trim().toUpperCase() !== matricula.toUpperCase(), texto: "Diferente da matrícula" },
    { ok: nova.length > 0 && nova === repetida, texto: "As duas senhas conferem" },
  ];
}

export function RegrasSenha({ regras }: { regras: { ok: boolean; texto: string }[] }) {
  return (
    <ul className="regras-senha" aria-label="Regras da senha">
      {regras.map((r) => (
        <li key={r.texto} className={r.ok ? "ok" : undefined}>
          {r.ok ? <Check size={16} aria-hidden /> : <Circle size={16} aria-hidden />}
          {r.texto}
          <span className="so-leitor-tela">{r.ok ? ": cumprida" : ": pendente"}</span>
        </li>
      ))}
    </ul>
  );
}
