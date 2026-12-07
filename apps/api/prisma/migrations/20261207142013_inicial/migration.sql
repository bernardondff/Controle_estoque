-- CreateTable
CREATE TABLE "itens" (
    "codigo" TEXT NOT NULL PRIMARY KEY,
    "numero" INTEGER NOT NULL,
    "nome" TEXT NOT NULL,
    "descricao" TEXT,
    "categoria" TEXT NOT NULL,
    "etiqueta_mnt" TEXT,
    "estoque_minimo" INTEGER NOT NULL DEFAULT 0,
    "local" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "fotos_item" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "item_codigo" TEXT NOT NULL,
    "caminho" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL,
    "criado_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "fotos_item_item_codigo_fkey" FOREIGN KEY ("item_codigo") REFERENCES "itens" ("codigo") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "movimentacoes" (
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
    CONSTRAINT "movimentacoes_item_codigo_fkey" FOREIGN KEY ("item_codigo") REFERENCES "itens" ("codigo") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "movimentacoes_estorno_de_fkey" FOREIGN KEY ("estorno_de") REFERENCES "movimentacoes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "estacoes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "cidade" TEXT
);

-- CreateTable
CREATE TABLE "usuarios" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "perfil" TEXT NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "itens_numero_key" ON "itens"("numero");

-- CreateIndex
CREATE INDEX "fotos_item_item_codigo_ordem_idx" ON "fotos_item"("item_codigo", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "movimentacoes_estorno_de_key" ON "movimentacoes"("estorno_de");

-- CreateIndex
CREATE INDEX "movimentacoes_item_codigo_data_hora_idx" ON "movimentacoes"("item_codigo", "data_hora");

-- CreateIndex
CREATE INDEX "movimentacoes_data_hora_idx" ON "movimentacoes"("data_hora");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");
