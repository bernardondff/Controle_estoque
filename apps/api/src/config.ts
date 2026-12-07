import path from "node:path";
import { fileURLToPath } from "node:url";

// Raiz do pacote da API (funciona a partir de src/ com tsx e de dist/ compilado).
export const RAIZ_API = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const RAIZ_PROJETO = path.resolve(RAIZ_API, "../..");

export const PASTA_UPLOADS = process.env.PASTA_UPLOADS ?? path.join(RAIZ_API, "uploads");
export const URL_BANCO = process.env.DATABASE_URL ?? `file:${path.join(RAIZ_API, "dados-dev.db")}`;

// Intervalo sugerido ao front para atualizar saldos (≤ 5 s, CLAUDE.md §10).
export const INTERVALO_ATUALIZACAO_MS = 4000;
