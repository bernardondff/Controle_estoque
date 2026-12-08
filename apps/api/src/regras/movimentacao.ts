import { z } from "zod";

/*
 * Regras da movimentação de estoque (CLAUDE.md §4):
 * RN01 saldo nunca negativo · RN02 saída exige estação e OS · RN06 inventário substitui o saldo
 * RN10 quantidades inteiras > 0 (inventário ≥ 0). RN03 (MNT) e RN05 (imutável) ficam no serviço/repositório.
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

export const MOTIVO_INVENTARIO = "Inventário";
export const QUANTIDADE_MAXIMA = 99999;

export type TipoNovo = "ENTRADA" | "SAIDA" | "INVENTARIO";

/** Saldo depois do lançamento; null quando a saída deixaria o saldo negativo (RN01). */
export function saldoPosterior(tipo: TipoNovo, quantidade: number, saldoAnterior: number): number | null {
  switch (tipo) {
    case "ENTRADA":
      return saldoAnterior + quantidade;
    case "SAIDA":
      return quantidade > saldoAnterior ? null : saldoAnterior - quantidade;
    case "INVENTARIO":
      return quantidade; // RN06: a contagem substitui o saldo; a diferença fica em saldo_anterior → saldo_posterior
  }
}

const textoOpcional = (max: number, rotulo: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() || undefined : v ?? undefined),
    z.string({ error: `${rotulo} inválido.` }).max(max, { error: `${rotulo}: no máximo ${max} caracteres.` }).optional(),
  );

export const esquemaNovaMovimentacao = z
  .object({
    item: z.string({ error: "Informe o item." }).trim().toUpperCase().regex(/^ALM\d{6}$/, { error: "Código de item inválido." }),
    tipo: z.enum(["ENTRADA", "SAIDA", "INVENTARIO"], { error: "Tipo deve ser ENTRADA, SAIDA ou INVENTARIO." }),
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
    // RN02
    if (m.tipo === "SAIDA") {
      if (!m.estacao) ctx.addIssue({ code: "custom", path: ["estacao"], message: "Informe a estação ou o cliente de destino." });
      if (!m.os) ctx.addIssue({ code: "custom", path: ["os"], message: "Informe o nº da OS ou do chamado." });
    }
    if (m.tipo !== "INVENTARIO") {
      const lista: readonly string[] = m.tipo === "SAIDA" ? MOTIVOS_SAIDA : MOTIVOS_ENTRADA;
      if (!m.motivo) ctx.addIssue({ code: "custom", path: ["motivo"], message: "Escolha o motivo." });
      else if (!lista.includes(m.motivo)) ctx.addIssue({ code: "custom", path: ["motivo"], message: "Motivo fora da lista." });
    }
  })
  .transform((m) => (m.tipo === "INVENTARIO" ? { ...m, motivo: MOTIVO_INVENTARIO } : { ...m, motivo: m.motivo! }));

export type NovaMovimentacao = z.infer<typeof esquemaNovaMovimentacao>;
