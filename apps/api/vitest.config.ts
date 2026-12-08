import os from "node:os";
import path from "node:path";
import { defineConfig } from "vitest/config";

// Testes de integração usam um banco SQLite temporário, nunca o dados-dev.db.
// Definido aqui (processo principal) para valer no globalSetup e nos workers.
process.env.DATABASE_URL = `file:${path.join(os.tmpdir(), `almox-teste-${process.pid}.db`)}`;
process.env.PASTA_UPLOADS = path.join(os.tmpdir(), `almox-teste-uploads-${process.pid}`);

export default defineConfig({
  test: {
    globalSetup: ["test/preparar-banco.ts"],
    setupFiles: ["test/limpar-banco.ts"],
    fileParallelism: false,
    exclude: ["dist/**", "node_modules/**"],
  },
});
