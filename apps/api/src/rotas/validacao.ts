import type { Response } from "express";
import type { ZodError } from "zod";

// 400 com mensagem por campo, em português (CLAUDE.md §6).
export function responderErroValidacao(res: Response, erro: ZodError) {
  const campos: Record<string, string> = {};
  for (const issue of erro.issues) {
    const campo = issue.path.join(".") || "_";
    campos[campo] ??= issue.message;
  }
  res.status(400).json({ erro: "Dados inválidos.", campos });
}
