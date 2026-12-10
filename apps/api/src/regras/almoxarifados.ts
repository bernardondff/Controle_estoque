import { z } from "zod";
import { normalizar } from "./busca.js";

/*
 * Almoxarifados — locais de estoque (RF20, atualização Storeroom, 10/12/2026).
 * O id é um slug gerado do nome (central, veiculo-equipe-norte) e não muda ao renomear,
 * porque as movimentações guardam o id. Desativar, nunca apagar.
 */

export const ALMOXARIFADO_CENTRAL = "central";

/** "Veículo — Equipe Norte" → "veiculo-equipe-norte". */
export function slugDoNome(nome: string): string {
  return normalizar(nome)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
}

const nome = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v),
  z
    .string({ error: "Informe o nome do almoxarifado." })
    .min(2, { error: "Informe o nome do almoxarifado (pelo menos 2 caracteres)." })
    .max(60, { error: "Nome: no máximo 60 caracteres." })
    .refine((n) => slugDoNome(n).length >= 2, { error: "Use letras ou números no nome." }),
);

export const esquemaNovoAlmoxarifado = z.object({ nome }).strict();

export const esquemaEdicaoAlmoxarifado = z
  .object({
    nome: nome.optional(),
    ativo: z.boolean({ error: "Use verdadeiro ou falso para \"ativo\"." }).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { error: "Nada para alterar." });
