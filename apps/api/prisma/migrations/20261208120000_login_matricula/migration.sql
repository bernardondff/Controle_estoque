-- CreateTable
CREATE TABLE "sessoes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "usuario_id" TEXT NOT NULL,
    "persistente" BOOLEAN NOT NULL,
    "criada_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_em" DATETIME NOT NULL,
    CONSTRAINT "sessoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "matricula" TEXT NOT NULL,
    "perfil" TEXT NOT NULL,
    "senha_hash" TEXT NOT NULL,
    "senha_provisoria" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "tentativas_falhas" INTEGER NOT NULL DEFAULT 0,
    "bloqueado_ate" DATETIME,
    "ultimo_acesso" DATETIME,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL
);
-- Usuários de teste do esboço: entram desativados, com senha impossível ("!" nunca confere com scrypt).
INSERT INTO "new_usuarios" ("id", "nome", "matricula", "perfil", "senha_hash", "senha_provisoria", "ativo", "atualizado_em")
SELECT "id", "nome", upper("id"), "perfil", '!', false, false, CURRENT_TIMESTAMP FROM "usuarios";
DROP TABLE "usuarios";
ALTER TABLE "new_usuarios" RENAME TO "usuarios";
CREATE UNIQUE INDEX "usuarios_matricula_key" ON "usuarios"("matricula");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Os de teste que não fizeram nenhuma movimentação não precisam ficar.
DELETE FROM "usuarios" WHERE "id" IN ('u-consulta', 'u-operador', 'u-admin')
  AND "id" NOT IN (SELECT DISTINCT "usuario_id" FROM "movimentacoes");

-- CreateIndex
CREATE INDEX "sessoes_usuario_id_idx" ON "sessoes"("usuario_id");

