-- CreateTable
CREATE TABLE "ordens_servico" (
    "numero" TEXT NOT NULL PRIMARY KEY,
    "titulo" TEXT NOT NULL,
    "estacao" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "prioridade" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'ABERTA',
    "descricao" TEXT,
    "responsavel_id" TEXT,
    "simulada" BOOLEAN NOT NULL DEFAULT false,
    "aberta_em" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluida_em" DATETIME,
    "atualizado_em" DATETIME NOT NULL,
    CONSTRAINT "ordens_servico_responsavel_id_fkey" FOREIGN KEY ("responsavel_id") REFERENCES "usuarios" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ordens_servico_status_aberta_em_idx" ON "ordens_servico"("status", "aberta_em");
