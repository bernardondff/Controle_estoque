import { z } from "zod";

/*
 * Regras da movimentação de estoque (CLAUDE.md §4):
 * RN02 saída exige estação e OS · RN10 quantidades inteiras > 0 (inventário ≥ 0)
 * RN11 quando o pedido fica pendente · RN15 transferência: origem ≠ destino.
 * O cálculo do saldo (RN01, RN06, RN12, RN16) está em saldo.ts; RN03 (MNT) e RN05 (imutável)
 * ficam no serviço/repositório.
 */

// Listas fechadas de motivos (CLAUDE.md §5). O front tem a mesma lista em apps/web/src/constantes.ts.
export const MOTIVOS_SAIDA = [
  "Manutenção corretiva",
  "Manutenção preventiva",
  "Instalação nova",
  "Substituição / troca",
  "Envio para conserto / garantia",
  "Descarte",
  "Outro",
] as const;

export const MOTIVOS_ENTRADA = [
  "Compra / recebimento",
  "Devolução de campo",
  "Retorno de conserto",
  "Transferência",
  "Outro",
] as const;

export const MOTIVOS_TRANSFERENCIA = [
  "Abastecer veículo / equipe",
  "Reorganização",
  "Devolução ao central",
  "Outro",
] as const;

export const MOTIVO_INVENTARIO = "Inventário";
export const QUANTIDADE_MAXIMA = 99999;

export type TipoNovo = "ENTRADA" | "SAIDA" | "INVENTARIO" | "TRANSFERENCIA";
export type Perfil = "CONSULTA" | "OPERADOR" | "ADMIN";

/**
 * RN11: fica pendente a saída ou transferência de item que exige aprovação e o inventário,
 * quando feitos por quem não é Administrador. Movimentação do Administrador nunca fica pendente.
 */
export function ficaPendente(tipo: TipoNovo, itemExigeAprovacao: boolean, perfil: Perfil): boolean {
  if (perfil === "ADMIN") return false;
  if (tipo === "INVENTARIO") return true;
  return (tipo === "SAIDA" || tipo === "TRANSFERENCIA") && itemExigeAprovacao;
}

const MOTIVOS: Record<Exclude<TipoNovo, "INVENTARIO">, readonly string[]> = {
  SAIDA: MOTIVOS_SAIDA,
  ENTRADA: MOTIVOS_ENTRADA,
  TRANSFERENCIA: MOTIVOS_TRANSFERENCIA,
};

const idAlmoxarifado = (rotulo: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toLowerCase() || undefined : v ?? undefined),
    z.string({ error: `${rotulo} inválido.` }).max(60, { error: `${rotulo} inválido.` }).optional(),
  );

const textoOpcional = (max: number, rotulo: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || undefined : v ?? undefined),
    z.string({ error: `${rotulo} inválido.` }).max(max, { error: `${rotulo}: no máximo ${max} caracteres.` }).optional(),
  );

export const esquemaNovaMovimentacao = z
  .object({
    item: z.string({ error: "Informe o item." }).trim().toUpperCase().regex(/^ALM\d{6}$/, { error: "Código de item inválido." }),
    tipo: z.enum(["ENTRADA", "SAIDA", "INVENTARIO", "TRANSFERENCIA"], {
      error: "Tipo deve ser ENTRADA, SAIDA, TRANSFERENCIA ou INVENTARIO.",
    }),
    almoxarifado: idAlmoxarifado("Almoxarifado"),
    destino: idAlmoxarifado("Destino"),
    quantidade: z
      .number({ error: "Informe a quantidade." })
      .int({ error: "A quantidade deve ser um número inteiro." })
      .min(0, { error: "A quantidade não pode ser negativa." })
      .max(QUANTIDADE_MAXIMA, { error: `A quantidade deve ser no máximo ${QUANTIDADE_MAXIMA}.` }),
    estacao: textoOpcional(80, "Estação"),
    os: textoOpcional(40, "Nº da OS"),
    motivo: textoOpcional(60, "Motivo"),
    observacao: textoOpcional(500, "Observação"),
  })
  .superRefine((m, ctx) => {
    // RN10
    if (m.tipo !== "INVENTARIO" && m.quantidade < 1) {
      ctx.addIssue({ code: "custom", path: ["quantidade"], message: "A quantidade deve ser maior que zero." });
    }
    if (!m.almoxarifado) {
      const rotulo = m.tipo === "TRANSFERENCIA" ? "Escolha o almoxarifado de origem." : "Escolha o almoxarifado.";
      ctx.addIssue({ code: "custom", path: ["almoxarifado"], message: rotulo });
    }
    // RN15
    if (m.tipo === "TRANSFERENCIA") {
      if (!m.destino) ctx.addIssue({ code: "custom", path: ["destino"], message: "Escolha o almoxarifado de destino." });
      else if (m.destino === m.almoxarifado) {
        ctx.addIssue({ code: "custom", path: ["destino"], message: "O destino precisa ser diferente da origem." });
      }
    }
    // RN02
    if (m.tipo === "SAIDA") {
      if (!m.estacao) ctx.addIssue({ code: "custom", path: ["estacao"], message: "Informe a estação ou o cliente de destino." });
      if (!m.os) ctx.addIssue({ code: "custom", path: ["os"], message: "Informe o nº da OS ou do chamado." });
    }
    if (m.tipo !== "INVENTARIO") {
      const lista = MOTIVOS[m.tipo];
      if (!m.motivo) ctx.addIssue({ code: "custom", path: ["motivo"], message: "Escolha o motivo." });
      else if (!lista.includes(m.motivo)) ctx.addIssue({ code: "custom", path: ["motivo"], message: "Motivo fora da lista." });
    }
  })
  .transform((m) => ({
    ...m,
    almoxarifado: m.almoxarifado!,
    destino: m.tipo === "TRANSFERENCIA" ? m.destino! : undefined,
    // Transferência e inventário não têm estação nem OS.
    estacao: m.tipo === "SAIDA" || m.tipo === "ENTRADA" ? m.estacao : undefined,
    os: m.tipo === "SAIDA" || m.tipo === "ENTRADA" ? m.os : undefined,
    motivo: m.tipo === "INVENTARIO" ? MOTIVO_INVENTARIO : m.motivo!,
  }));

export type NovaMovimentacao = z.infer<typeof esquemaNovaMovimentacao>;
