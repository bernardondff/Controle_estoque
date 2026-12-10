-- Atualização Storeroom (10/12/2026): almoxarifados, transferência, aprovação e níveis de estoque.
-- Movimentações antigas ficam no almoxarifado central.
-- CreateTable
CREATE TABLE "almoxarifados" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Semente: almoxarifado central
INSERT INTO "almoxarifados" ("id", "nome", "ativo") VALUES ('central', 'Almoxarifado central', true);

-- CreateTable
CREATE TABLE "aprovacoes" (
    "movimentacao_id" TEXT NOT NULL PRIMARY KEY,
    "aprovada" BOOLEAN NOT NULL,
    "motivo_rejeicao" TEXT,
    "usuario_id" TEXT NOT NULL,
    "data_hora" DATETIME NOT NULL,
    "saldo_anterior" INTEGER,
    "saldo_posterior" INTEGER,
    CONSTRAINT "aprovacoes_movimentacao_id_fkey" FOREIGN KEY ("movimentacao_id") REFERENCES "movimentacoes" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "aprovacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_itens" (
    "codigo" TEXT NOT NULL PRIMARY KEY,
    "numero" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "categoria" TEXT NOT NULL,
    "etiqueta_mnt" TEXT,
    "estoque_minimo" INTEGER NOT NULL DEFAULT 0,
    "ponto_reposicao" INTEGER NOT NULL DEFAULT 0,
    "estoque_maximo" INTEGER NOT NULL DEFAULT 0,
    "exige_aprovacao" BOOLEAN NOT NULL DEFAULT false,
    "local" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL
);
INSERT INTO "new_itens" ("ativo", "atualizado_em", "categoria", "codigo", "criado_em", "descricao", "estoque_minimo", "etiqueta_mnt", "local", "nome", "numero") SELECT "ativo", "atualizado_em", "categoria", "codigo", "criado_em", "descricao", "estoque_minimo", "etiqueta_mnt", "local", "nome", "numero" FROM "itens";
DROP TABLE "itens";
ALTER TABLE "new_itens" RENAME TO "itens";
CREATE UNIQUE INDEX "itens_numero_key" ON "itens"("numero");
CREATE TABLE "new_movimentacoes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "item_codigo" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "saldo_anterior" INTEGER NOT NULL,
    "saldo_posterior" INTEGER NOT NULL,
    "data_hora" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuario_id" TEXT NOT NULL,
    "estacao" TEXT,
    "os" TEXT,
    "motivo" TEXT NOT NULL,
    "observacao" TEXT,
    "estorno_de" TEXT,
    "almoxarifado_id" TEXT NOT NULL,
    "almoxarifado_destino_id" TEXT,
    "pendente" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "movimentacoes_item_codigo_fkey" FOREIGN KEY ("item_codigo") REFERENCES "itens" ("codigo") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_estorno_de_fkey" FOREIGN KEY ("estorno_de") REFERENCES "movimentacoes" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_almoxarifado_id_fkey" FOREIGN KEY ("almoxarifado_id") REFERENCES "almoxarifados" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_almoxarifado_destino_id_fkey" FOREIGN KEY ("almoxarifado_destino_id") REFERENCES "almoxarifados" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_movimentacoes" ("data_hora", "estacao", "estorno_de", "id", "item_codigo", "motivo", "observacao", "os", "quantidade", "saldo_anterior", "saldo_posterior", "tipo", "usuario_id", "almoxarifado_id") SELECT "data_hora", "estacao", "estorno_de", "id", "item_codigo", "motivo", "observacao", "os", "quantidade", "saldo_anterior", "saldo_posterior", "tipo", "usuario_id", 'central' FROM "movimentacoes";
DROP TABLE "movimentacoes";
ALTER TABLE "new_movimentacoes" RENAME TO "movimentacoes";
CREATE UNIQUE INDEX "movimentacoes_estorno_de_key" ON "movimentacoes"("estorno_de");
CREATE INDEX "movimentacoes_item_codigo_data_hora_idx" ON "movimentacoes"("item_codigo", "data_hora");
CREATE INDEX "movimentacoes_data_hora_idx" ON "movimentacoes"("data_hora");
CREATE INDEX "movimentacoes_pendente_idx" ON "movimentacoes"("pendente");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "aprovacoes_data_hora_idx" ON "aprovacoes"("data_hora");
